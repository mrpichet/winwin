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
  const [report, setReport] = useState<ProblemImportReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(false);
  const [open, setOpen] = useState(false);

  const clearPreview = () => {
    setRows([]);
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

  const preview = async () => {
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
    setReport(null);
    setBusy(true);
    setError('');
    try {
      setReport(await previewProblemImport(flowId, version, parsed.rows));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!report?.readyToImport || imported) return;
    setBusy(true);
    setError('');
    try {
      const outcome = await confirmProblemImport(flowId, version, rows);
      setReport(outcome.report);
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
              void preview();
            }}>
              Preview
            </button>
          )}
          <p className="hint">คอลัมน์ ID ใน Excel จะไม่ถูกนำเข้า ระบบ CAR สร้าง ID ใหม่ให้ · Weight รับทศนิยมได้ไม่เกิน 18 ตำแหน่ง</p>
          {busy && <p role="status" aria-live="polite">{report ? 'กำลังนำเข้าข้อมูล…' : 'กำลังตรวจสอบข้อมูล…'}</p>}
          {error && <p className="banner banner-danger" role="alert">{error}</p>}
          {report && (
            <section aria-label="ผลการตรวจสอบ Excel">
          <p role="status">
            {imported
              ? `นำเข้าสำเร็จ ${report.importedRows} แถว · ล้มเหลว ${report.failedRows} แถว`
              : `ข้อมูล ${report.totalRows} แถว · พร้อมนำเข้า ${report.validRows} · ผิดพลาด ${report.failedRows} · แถวว่าง ${report.skippedRows}`}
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
          {rows.length > 0 && (
            <div className="table-wrap problem-import-preview">
              <table className="table">
                <caption>Preview — ID จะถูกสร้างโดย CAR</caption>
                <thead>
                  <tr>
                    <th scope="col">Excel row</th>
                    <th scope="col">Problem Name</th>
                    <th scope="col">Category</th>
                    <th scope="col">Description</th>
                    <th scope="col">Frequency</th>
                    <th scope="col">Weight</th>
                    <th scope="col">Project ID</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.rowNumber}>
                      <td>{row.rowNumber}</td>
                      <td>{row.problemName}</td>
                      <td>{row.category}</td>
                      <td>{row.description}</td>
                      <td>{row.frequency}</td>
                      <td>{row.weight}</td>
                      <td>{row.projectId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !report.readyToImport || imported}
            onClick={() => {
              void confirm();
            }}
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
