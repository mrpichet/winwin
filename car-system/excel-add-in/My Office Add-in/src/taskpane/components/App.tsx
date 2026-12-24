import React, { useEffect, useState } from 'react';
import {
  confirmProblemImport,
  getSession,
  ImportValidationError,
  listFlows,
  problemImportRowErrors,
  problemImportSummary,
  previewProblemImport,
  type FlowListItem,
  type ProblemImportReport,
  type ProblemImportRow,
} from '../problemImportApi';
import {
  autoMatchColumns,
  buildRowsFromMapping,
  CAR_IMPORT_FIELDS,
  missingRequiredFields,
  readActiveWorksheetSnapshot,
  type CarImportFieldKey,
  type ColumnMapping,
  type WorksheetSnapshot,
} from '../problemImport';
import {
  selectedValidProblemImportRows,
  selectAllProblemImportRows,
  toggleProblemImportRow,
} from '../problemImportSelection';

export default function App({ title = 'CAR Excel Import' }: { title?: string }) {
  const [flows, setFlows] = useState<FlowListItem[]>([]);
  const [flowId, setFlowId] = useState('');
  const [snapshot, setSnapshot] = useState<WorksheetSnapshot | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [ignoredHeaders, setIgnoredHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<ProblemImportRow[]>([]);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<Set<number>>(new Set());
  const [report, setReport] = useState<ProblemImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [imported, setImported] = useState(false);
  const selectedValidRows = selectedValidProblemImportRows(rows, selectedRowNumbers, report);

  const loadFlowsList = async () => {
    setBusy(true);
    setError('');
    setStatus('Loading CAR flows…');
    try {
      await getSession();
      const accessibleFlows = await listFlows();
      const editable = accessibleFlows.filter((flow) => flow.canEdit);
      setFlows(editable);
      if (flowId && !editable.some((f) => f.id === flowId)) {
        setFlowId('');
      }
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
      setStatus('');
    }
  };

  useEffect(() => {
    let active = true;
    setBusy(true);
    setStatus('Loading CAR flows…');
    void getSession()
      .then(() => listFlows())
      .then((accessibleFlows) => {
        if (active) setFlows(accessibleFlows.filter((flow) => flow.canEdit));
      })
      .catch((reason: unknown) => {
        if (active) setError(messageOf(reason));
      })
      .finally(() => {
        if (active) {
          setBusy(false);
          setStatus('');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const resetPreview = () => {
    setSnapshot(null);
    setMapping(null);
    setIgnoredHeaders([]);
    setRows([]);
    setSelectedRowNumbers(new Set());
    setReport(null);
    setError('');
    setStatus('');
    setImported(false);
  };

  const resolveLatestFlow = async (targetFlowId: string): Promise<FlowListItem | null> => {
    const latestList = (await listFlows()).filter((f) => f.canEdit);
    setFlows(latestList);
    return latestList.find((f) => f.id === targetFlowId) ?? null;
  };

  const runPreviewWithMapping = async (
    flow: FlowListItem,
    sheet: WorksheetSnapshot,
    nextMapping: ColumnMapping
  ) => {
    const built = buildRowsFromMapping(sheet, nextMapping);
    setIgnoredHeaders(built.ignoredHeaders ?? []);
    if (built.error) {
      setRows([]);
      setSelectedRowNumbers(new Set());
      setReport(null);
      setError(built.error);
      setStatus('');
      return;
    }
    const latestFlow = (await resolveLatestFlow(flow.id)) ?? flow;
    setRows(built.rows);
    setSelectedRowNumbers(selectAllProblemImportRows(built.rows));
    const result = await previewProblemImport(latestFlow.id, latestFlow.version, built.rows);
    setReport(result);
    setStatus(`Preview ready from ${sheet.address}. Review every row before confirming.`);
  };

  const sendToCar = async () => {
    const flow = flows.find((candidate) => candidate.id === flowId);
    if (!flow) {
      setError('Choose a CAR that you can edit.');
      return;
    }
    setBusy(true);
    setError('');
    setReport(null);
    setStatus('Reading the active worksheet…');
    try {
      const sheet = await readActiveWorksheetSnapshot();
      if (sheet.error) {
        setSnapshot(null);
        setMapping(null);
        setError(sheet.error);
        setStatus('');
        return;
      }
      const autoMapped = autoMatchColumns(sheet.headers);
      setSnapshot(sheet);
      setMapping(autoMapped);
      const missing = missingRequiredFields(autoMapped);
      if (missing.length > 0) {
        setRows([]);
        setSelectedRowNumbers(new Set());
        setIgnoredHeaders([]);
        setStatus('Some required columns were not auto-matched. Map them below, then click Preview.');
        return;
      }
      setStatus('Validating mapped rows…');
      await runPreviewWithMapping(flow, sheet, autoMapped);
    } catch (reason) {
      setStatus('');
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  const previewCurrentMapping = async () => {
    const flow = flows.find((candidate) => candidate.id === flowId);
    if (!flow || !mapping) return;
    setBusy(true);
    setError('');
    setReport(null);
    setStatus('Reading latest worksheet values and validating…');
    try {
      const freshSheet = await readActiveWorksheetSnapshot();
      if (freshSheet.error) {
        setError(freshSheet.error);
        setStatus('');
        return;
      }
      setSnapshot(freshSheet);
      await runPreviewWithMapping(flow, freshSheet, mapping);
    } catch (reason) {
      setStatus('');
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  const updateMappingField = (fieldKey: CarImportFieldKey, rawValue: string) => {
    if (!mapping) return;
    const nextIndex = rawValue === '' ? null : Number(rawValue);
    setMapping({ ...mapping, [fieldKey]: Number.isInteger(nextIndex) ? nextIndex : null });
    setReport(null);
    setImported(false);
  };

  const confirmImport = async () => {
    const flow = flows.find((candidate) => candidate.id === flowId);
    if (!flow || !report || selectedValidRows.length === 0 || report.globalErrors.length > 0 || imported) return;
    setBusy(true);
    setError('');
    setStatus('Importing rows into CAR…');
    try {
      const latestFlow = (await resolveLatestFlow(flow.id)) ?? flow;
      const outcome = await confirmProblemImport(latestFlow.id, latestFlow.version, selectedValidRows);
      setReport((current) => current
        ? mergeImportReports(current, outcome.report)
        : outcome.report);
      if (outcome.flow) {
        setImported(true);
        setStatus(`Import complete: ${outcome.report.importedRows} imported, ${outcome.report.failedRows} failed.`);
        setFlows((current) => current.map((item) => item.id === flow.id
          ? { ...item, version: item.version + 1 }
          : item));
      } else {
        setError('The import was not saved. Review the returned row errors.');
      }
    } catch (reason) {
      if (reason instanceof ImportValidationError) {
        setReport((current) => current
          ? mergeImportReports(current, reason.report)
          : reason.report);
      }
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  const selectedFlow = flows.find((flow) => flow.id === flowId);

  return (
    <main style={{ padding: 16, fontFamily: 'Arial, sans-serif', color: '#242424' }}>
      <h2>{title}</h2>
      <p>Send the active worksheet to Step 2: Problem Table. The Excel ID column is ignored; CAR generates IDs. Format Weight as Text to retain more than 15 significant digits.</p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <label htmlFor="car-flow-select">CAR</label>
        <button type="button" disabled={busy} onClick={() => void loadFlowsList()} style={{ fontSize: 12 }}>
          Refresh CARs
        </button>
      </div>
      <select
        id="car-flow-select"
        aria-label="CAR"
        value={flowId}
        disabled={busy || flows.length === 0}
        onChange={(event) => {
          setFlowId(event.target.value);
          resetPreview();
        }}
        style={{ display: 'block', width: '100%', minHeight: 34, marginBottom: 12 }}
      >
        <option value="">Select a CAR you can edit</option>
        {flows.map((flow) => <option key={flow.id} value={flow.id}>{flow.code} — {flow.title}</option>)}
      </select>

      <button type="button" disabled={busy || !selectedFlow || imported} onClick={() => void sendToCar()}>
        Send to CAR
      </button>
      <button type="button" disabled={busy || (!snapshot && rows.length === 0) || imported} onClick={resetPreview} style={{ marginLeft: 8 }}>
        Clear preview
      </button>

      {snapshot && mapping && (
        <section
          aria-label="Column Mapping"
          style={{
            marginTop: 12,
            marginBottom: 12,
            padding: 10,
            border: '1px solid #d0d7de',
            borderRadius: 6,
            background: '#f8fafc',
          }}
        >
          <strong style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
            Column Mapping ({snapshot.headers.length} columns detected)
          </strong>
          <div style={{ display: 'grid', gap: 6 }}>
            {CAR_IMPORT_FIELDS.map((field) => (
              <label key={field.key} style={{ display: 'grid', gridTemplateColumns: '110px 1fr', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <span>
                  {field.label}
                  {field.required ? ' *' : ''}
                </span>
                <select
                  aria-label={`Map ${field.label}`}
                  value={mapping[field.key] === null ? '' : String(mapping[field.key])}
                  disabled={busy || imported}
                  onChange={(event) => updateMappingField(field.key, event.target.value)}
                  style={{ minHeight: 28, fontSize: 12 }}
                >
                  <option value="">— (Skip / Not mapped) —</option>
                  {snapshot.headers.map((header, index) => (
                    <option key={`${header}-${index}`} value={String(index)}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {ignoredHeaders.length > 0 && (
            <p style={{ margin: '8px 0 4px', fontSize: 12, color: '#57606a' }}>
              Ignored extra columns: {ignoredHeaders.join(', ')}
            </p>
          )}
          <button
            type="button"
            disabled={busy || !selectedFlow || imported}
            onClick={() => void previewCurrentMapping()}
            style={{ marginTop: 8 }}
          >
            Preview with mapping
          </button>
        </section>
      )}

      {status && <p role="status" aria-live="polite">{status}</p>}
      {error && <p role="alert" style={{ color: '#b10e1c' }}>{error}</p>}
      {flows.length === 0 && !busy && !error && <p>No CAR flows are available yet.</p>}

      {report && (
        <section aria-label="Import preview" style={{ marginTop: 16 }}>
          <h3>{imported ? 'Import results' : 'Review before import'}</h3>
          <p>{problemImportSummary(report, imported)}</p>
          {report.globalErrors.length > 0 && (
            <ul role="alert">{report.globalErrors.map((message) => <li key={message}>{message}</li>)}</ul>
          )}
          {problemImportRowErrors(report).length > 0 && (
            <ul role="alert" style={{ color: '#b10e1c' }}>
              {problemImportRowErrors(report).map((message) => <li key={message}>{message}</li>)}
            </ul>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <button
              type="button"
              disabled={busy || imported}
              onClick={() => setSelectedRowNumbers(selectAllProblemImportRows(rows))}
            >
              Select All
            </button>
            <button
              type="button"
              disabled={busy || imported || selectedRowNumbers.size === 0}
              onClick={() => setSelectedRowNumbers(new Set())}
            >
              Clear Selection
            </button>
            <span role="status" aria-live="polite">
              Selected valid rows: {selectedValidRows.length}
            </span>
          </div>
          <div style={{ overflowX: 'auto', maxHeight: '40vh', marginBottom: 12 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr>
                  {['Select', 'Row', 'Problem Name', 'Category', 'Frequency', 'Weight', 'Project ID', 'Status'].map((header) => (
                    <th key={header} scope="col" style={{ textAlign: 'left', borderBottom: '1px solid #888', padding: 4 }}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const result = report.rows.find((item) => item.rowNumber === row.rowNumber);
                  return (
                    <tr key={row.rowNumber}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select row ${row.rowNumber}`}
                          checked={selectedRowNumbers.has(row.rowNumber)}
                          disabled={busy || imported}
                          onChange={(event) => {
                            setSelectedRowNumbers((current) =>
                              toggleProblemImportRow(current, row.rowNumber, event.target.checked)
                            );
                          }}
                        />
                      </td>
                      <td>{row.rowNumber}</td>
                      <td>{row.problemName}</td>
                      <td>{row.category}</td>
                      <td>{row.frequency}</td>
                      <td>{row.weight}</td>
                      <td>{row.projectId}</td>
                      <td>{result?.status ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            disabled={busy || selectedValidRows.length === 0 || report.globalErrors.length > 0 || imported}
            onClick={() => void confirmImport()}
          >
            {imported ? 'Imported' : 'Confirm import'}
          </button>
        </section>
      )}
    </main>
  );
}

function mergeImportReports(
  current: ProblemImportReport,
  updated: ProblemImportReport
): ProblemImportReport {
  const updatedRows = new Map(updated.rows.map((row) => [row.rowNumber, row]));
  const rows = current.rows.map((row) => updatedRows.get(row.rowNumber) ?? row);
  return {
    ...current,
    totalRows: rows.length,
    validRows: rows.filter((row) => row.status === 'VALID').length,
    failedRows: rows.filter((row) => row.status === 'INVALID').length,
    skippedRows: rows.filter((row) => row.status === 'SKIPPED').length,
    importedRows: updated.importedRows,
    readyToImport: updated.readyToImport,
    globalErrors: [...new Set([...current.globalErrors, ...updated.globalErrors])],
    rows,
  };
}

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}
