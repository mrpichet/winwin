import React, { useEffect, useState } from 'react';
import {
  confirmProblemImport,
  getSession,
  ImportValidationError,
  listFlows,
  problemImportRowErrors,
  problemImportSummary,
  previewProblemImport,
  setActor,
  type FlowListItem,
  type ProblemImportReport,
  type ProblemImportRow,
  type SessionInfo,
} from '../problemImportApi';
import { readActiveWorksheetRows } from '../problemImport';
import {
  selectedValidProblemImportRows,
  selectAllProblemImportRows,
  toggleProblemImportRow,
} from '../problemImportSelection';

export default function App({ title = 'CAR Excel Import' }: { title?: string }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [flows, setFlows] = useState<FlowListItem[]>([]);
  const [actorChoice, setActorChoice] = useState('');
  const [flowId, setFlowId] = useState('');
  const [rows, setRows] = useState<ProblemImportRow[]>([]);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<Set<number>>(new Set());
  const [report, setReport] = useState<ProblemImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [imported, setImported] = useState(false);
  const selectedValidRows = selectedValidProblemImportRows(rows, selectedRowNumbers, report);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setStatus('Loading CAR session…');
    void getSession()
      .then(async (current) => {
        if (!active) return;
        setSession(current);
        setActorChoice(current.actor?.id ?? '');
        if (current.actor) {
          const accessibleFlows = await listFlows();
          if (active) setFlows(accessibleFlows.filter((flow) => flow.canEdit));
        }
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
    setRows([]);
    setSelectedRowNumbers(new Set());
    setReport(null);
    setError('');
    setStatus('');
    setImported(false);
  };

  const chooseActor = async () => {
    if (!actorChoice) return;
    setBusy(true);
    setError('');
    setStatus('Setting the CAR actor…');
    try {
      const current = await setActor(actorChoice);
      setSession(current);
      const accessibleFlows = await listFlows();
      setFlows(accessibleFlows.filter((flow) => flow.canEdit));
      setFlowId('');
      resetPreview();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
      setStatus('');
    }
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
    setStatus('Reading the active worksheet and validating rows…');
    try {
      const worksheet = await readActiveWorksheetRows();
      if (worksheet.error) {
        setError(worksheet.error);
        return;
      }
      setRows(worksheet.rows);
      setSelectedRowNumbers(selectAllProblemImportRows(worksheet.rows));
      const result = await previewProblemImport(flow.id, flow.version, worksheet.rows);
      setReport(result);
      setStatus(`Preview ready from ${worksheet.address}. Review every row before confirming.`);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    const flow = flows.find((candidate) => candidate.id === flowId);
    if (!flow || !report || selectedValidRows.length === 0 || report.globalErrors.length > 0 || imported) return;
    setBusy(true);
    setError('');
    setStatus('Importing rows into CAR…');
    try {
      const outcome = await confirmProblemImport(flow.id, flow.version, selectedValidRows);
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

      {session && (
        <section style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
          <label>
            CAR actor
            <select
              aria-label="CAR actor"
              value={actorChoice}
              disabled={busy}
              onChange={(event) => setActorChoice(event.target.value)}
              style={{ display: 'block', width: '100%', minHeight: 34, marginTop: 4 }}
            >
              <option value="">Select actor</option>
              {session.users.filter((user) => user.active).map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </select>
          </label>
          <button type="button" disabled={busy || !actorChoice} onClick={() => void chooseActor()}>
            Use actor
          </button>
        </section>
      )}

      <label>
        CAR
        <select
          aria-label="CAR"
          value={flowId}
          disabled={busy || flows.length === 0}
          onChange={(event) => {
            setFlowId(event.target.value);
            resetPreview();
          }}
          style={{ display: 'block', width: '100%', minHeight: 34, marginTop: 4, marginBottom: 12 }}
        >
          <option value="">Select a CAR you can edit</option>
          {flows.map((flow) => <option key={flow.id} value={flow.id}>{flow.code} — {flow.title}</option>)}
        </select>
      </label>

      <button type="button" disabled={busy || !selectedFlow || imported} onClick={() => void sendToCar()}>
        Send to CAR
      </button>
      <button type="button" disabled={busy || rows.length === 0 || imported} onClick={resetPreview} style={{ marginLeft: 8 }}>
        Clear preview
      </button>

      {status && <p role="status" aria-live="polite">{status}</p>}
      {error && <p role="alert" style={{ color: '#b10e1c' }}>{error}</p>}
      {flows.length === 0 && session?.actor && !busy && <p>No editable CAR flows are available for this actor.</p>}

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
