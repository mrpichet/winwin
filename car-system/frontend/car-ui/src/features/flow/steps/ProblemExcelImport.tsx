import { useState } from 'react';
import { confirmProblemImport, previewProblemImport, type ProblemImportReport, type ProblemImportRow } from '../../../api/flowApi';
import type { FlowDetail } from '../../../api/flowTypes';
import { errorMessage } from '../../../api/errors';
import { loadProblemWorkbook, parseProblemWorksheet, type ProblemWorkbook } from '../problemExcel';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function ProblemExcelImport({
  flowId,
  version,
  onImported,
}: {
  flowId: string;
  version: number;
  onImported: (flow: FlowDetail) => void;
}) {
  const [workbook, setWorkbook] = useState<ProblemWorkbook | null>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [sheetName, setSheetName] = useState('');
  const [rows, setRows] = useState<ProblemImportRow[]>([]);
  const [selectedRowNumbers, setSelectedRowNumbers] = useState<Set<number>>(new Set());
  const [report, setReport] = useState<ProblemImportReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(false);
  const [open, setOpen] = useState(false);

  const validRowNumbers = new Set(
    report?.rows.filter((row) => row.status === 'VALID').map((row) => row.rowNumber) ?? [],
  );
  const selectedValidRows = rows.filter((row) =>
    selectedRowNumbers.has(row.rowNumber) && validRowNumbers.has(row.rowNumber),
  );

  const clearPreview = () => {
    setRows([]);
    setSelectedRowNumbers(new Set());
    setReport(null);
    setError('');
    setImported(false);
  };

  const selectFile = async (file: File | undefined) => {
    clearPreview();
    setWorkbook(null);
    setSheets([]);
    setSheetName('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx') || (file.type && file.type !== XLSX_MIME && file.type !== 'application/octet-stream')) {
      setError('เลือกไฟล์ .xlsx เท่านั้น');
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      setError('ไฟล์ต้องมีขนาดมากกว่า 0 และไม่เกิน 10 MB');
      return;
    }
    setBusy(true);
    try {
      const loaded = await loadProblemWorkbook(file);
      if (loaded.length === 0) {
        setError('ไฟล์นี้ไม่มี worksheet');
        return;
      }
      const names = loaded.map((sheet) => sheet.sheet);
      setWorkbook(loaded);
      setSheets(names);
      if (names.length === 1) setSheetName(names[0] ?? '');
    } catch {
      setError('อ่านไฟล์ Excel ไม่สำเร็จ ตรวจสอบว่าเป็นไฟล์ .xlsx ที่ถูกต้อง');
    } finally {
      setBusy(false);
    }
  };

  const preview = () => {
    if (!workbook || !sheetName) {
      setError('กรุณาเลือก worksheet');
      return;
    }
    const worksheet = workbook.find((sheet) => sheet.sheet === sheetName);
    if (!worksheet) {
      setError('ไม่พบ worksheet ที่เลือก');
      return;
    }
    const parsed = parseProblemWorksheet(worksheet.data);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setRows(parsed.rows);
    setSelectedRowNumbers(new Set(parsed.rows.map((row) => row.rowNumber)));
    setReport(null);
    setError('');
  };

  const validateSelected = async () => {
    const selected = rows.filter((row) => selectedRowNumbers.has(row.rowNumber));
    if (selected.length === 0) {
      setError('กรุณาเลือกอย่างน้อยหนึ่งแถว');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setReport(await previewProblemImport(flowId, version, selected));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!report || selectedValidRows.length === 0 || report.globalErrors.length > 0 || imported) return;
    setBusy(true);
    setError('');
    try {
      const outcome = await confirmProblemImport(flowId, version, selectedValidRows);
      setReport((current) => {
        if (!current) return outcome.report;
        const updatedRows = new Map(outcome.report.rows.map((row) => [row.rowNumber, row]));
        const mergedRows = current.rows.map((row) => updatedRows.get(row.rowNumber) ?? row);
        const globalErrors = [...new Set([...current.globalErrors, ...outcome.report.globalErrors])];
        return {
          ...current,
          totalRows: mergedRows.length,
          validRows: mergedRows.filter((row) => row.status === 'VALID').length,
          failedRows: mergedRows.filter((row) => row.status === 'INVALID').length,
          skippedRows: mergedRows.filter((row) => row.status === 'SKIPPED').length,
          importedRows: outcome.report.importedRows,
          readyToImport: outcome.report.readyToImport,
          globalErrors,
          rows: mergedRows,
        };
      });
      if (outcome.flow) {
        setImported(true);
        onImported(outcome.flow);
      } else {
        setError('ข้อมูลไม่ผ่านการตรวจ จึงยังไม่มีการบันทึก');
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="problem-import">
      <button
        type="button"
        className="btn"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        Import Excel
      </button>
      {open && (
        <div className="problem-import-panel">
          <label className="problem-import-file">
            <span>เลือกไฟล์ Excel (.xlsx)</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-label="เลือกไฟล์ Excel"
              disabled={busy || imported}
              onChange={(event) => {
                void selectFile(event.currentTarget.files?.[0]);
              }}
            />
          </label>
          {sheets.length > 1 && (
            <label className="problem-import-sheet">
              Worksheet
              <select
                aria-label="เลือก worksheet"
                value={sheetName}
                disabled={busy || imported}
                onChange={(event) => {
                  setSheetName(event.target.value);
                  clearPreview();
                }}
              >
                <option value="">เลือก worksheet</option>
                {sheets.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
          )}
          {workbook && (
            <button type="button" className="btn" disabled={busy || !sheetName || imported} onClick={() => {
              preview();
            }}>
              Preview
            </button>
          )}
          <p className="hint">เลือกเฉพาะแถวที่ต้องการนำเข้า แล้วตรวจสอบก่อนยืนยัน · Import ต้องมี Problem Name, Frequency และ Weight; การส่งออกไม่บังคับให้ข้อมูลครบ · คอลัมน์ ID จะถูกสร้างใหม่โดย CAR</p>
          {busy && <p role="status" aria-live="polite">กำลังตรวจสอบข้อมูล…</p>}
          {error && <p className="banner banner-danger" role="alert">{error}</p>}
          {rows.length > 0 && (
            <>
              <p role="status">
                เลือก {selectedRowNumbers.size} จาก {rows.length} แถว
                {report && ` · พร้อมนำเข้า ${String(selectedValidRows.length)} แถว`}
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="btn"
                  disabled={busy || imported}
                  onClick={() => {
                    setSelectedRowNumbers(new Set(rows.map((row) => row.rowNumber)));
                    setReport(null);
                    setError('');
                  }}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy || imported || selectedRowNumbers.size === 0}
                  onClick={() => {
                    setSelectedRowNumbers(new Set());
                    setReport(null);
                    setError('');
                  }}
                >
                  Clear Selection
                </button>
              </div>
              <div className="table-wrap problem-import-preview">
                <table className="table">
                  <caption>Preview — เลือกแถวที่จะตรวจสอบและนำเข้า</caption>
                  <thead>
                    <tr>
                      <th scope="col">เลือก</th>
                      <th scope="col">Excel row</th>
                      <th scope="col">Problem Name</th>
                      <th scope="col">Category</th>
                      <th scope="col">Description</th>
                      <th scope="col">Frequency</th>
                      <th scope="col">Weight</th>
                      <th scope="col">Project ID</th>
                      <th scope="col">ผลตรวจสอบ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const result = report?.rows.find((item) => item.rowNumber === row.rowNumber);
                      return (
                        <tr key={row.rowNumber}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`เลือกแถว Excel ${String(row.rowNumber)}`}
                              checked={selectedRowNumbers.has(row.rowNumber)}
                              disabled={busy || imported}
                              onChange={(event) => {
                                setSelectedRowNumbers((selected) => {
                                  const next = new Set(selected);
                                  if (event.target.checked) next.add(row.rowNumber);
                                  else next.delete(row.rowNumber);
                                  return next;
                                });
                                setReport(null);
                                setError('');
                              }}
                            />
                          </td>
                          <td>{row.rowNumber}</td>
                          <td>{row.problemName}</td>
                          <td>{row.category}</td>
                          <td>{row.description}</td>
                          <td>{row.frequency}</td>
                          <td>{row.weight}</td>
                          <td>{row.projectId}</td>
                          <td>
                            {result?.status === 'INVALID' && (
                              <ul className="problem-import-errors" role="alert">
                                {result.issues.map((issue) => (
                                  <li key={`${issue.field}-${issue.message}`}>
                                    {issue.field}: {issue.message}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {result?.status === 'VALID' && 'ผ่านการตรวจสอบ'}
                            {result?.status === 'SKIPPED' && 'แถวว่าง'}
                            {result?.status === 'IMPORTED' && 'นำเข้าแล้ว'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="btn"
                disabled={busy || imported || selectedRowNumbers.size === 0}
                onClick={() => { void validateSelected(); }}
              >
                Validate selected rows
              </button>
            </>
          )}
          {report && (
            <section aria-label="ผลการตรวจสอบ Excel">
              <p role="status">
                {imported
                  ? `นำเข้าสำเร็จ ${report.importedRows} แถว · ล้มเหลว ${report.failedRows} แถว`
                  : `ข้อมูลที่เลือก ${report.totalRows} แถว · พร้อมนำเข้า ${report.validRows} · ผิดพลาด ${report.failedRows} · แถวว่าง ${report.skippedRows}`}
              </p>
              {report.globalErrors.length > 0 && (
                <ul className="banner banner-danger" role="alert">
                  {report.globalErrors.map((message) => <li key={message}>{message}</li>)}
                </ul>
              )}
              {report.rows.some((row) => row.status === 'INVALID') && (
                <ul className="problem-import-errors" role="alert">
                  {report.rows.filter((row) => row.status === 'INVALID').flatMap((row) =>
                    row.issues.map((issue) => (
                      <li key={`${row.rowNumber}-${issue.field}-${issue.message}`}>
                        แถวที่ {row.rowNumber} ({issue.field}): {issue.message}
                      </li>
                    )),
                  )}
                </ul>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || selectedValidRows.length === 0 || report.globalErrors.length > 0 || imported}
                onClick={() => { void confirm(); }}
              >
                {imported ? 'นำเข้าแล้ว' : 'ยืนยันนำเข้า'}
              </button>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
