import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProblemExcelImport } from './ProblemExcelImport';

const { confirmProblemImport, previewProblemImport, loadProblemWorkbook, parseProblemWorksheet } = vi.hoisted(() => ({
  confirmProblemImport: vi.fn(),
  previewProblemImport: vi.fn(),
  loadProblemWorkbook: vi.fn(),
  parseProblemWorksheet: vi.fn(),
}));

vi.mock('../../../api/flowApi', () => ({ confirmProblemImport, previewProblemImport }));
vi.mock('../problemExcel', () => ({ loadProblemWorkbook, parseProblemWorksheet }));

const rows = [{
  rowNumber: 2,
  problemName: 'Broken build',
  category: 'Quality',
  description: 'Build fails',
  frequency: '3',
  weight: '1.234567890123456789',
  projectId: 'PRJ-A',
}];
const validReport = {
  totalRows: 1,
  validRows: 1,
  failedRows: 0,
  skippedRows: 0,
  importedRows: 0,
  readyToImport: true,
  globalErrors: [],
  rows: [{ rowNumber: 2, status: 'VALID', issues: [] }],
};

describe('ProblemExcelImport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadProblemWorkbook.mockResolvedValue([{ sheet: 'Problems', data: [] }]);
    parseProblemWorksheet.mockReturnValue({ rows, error: null });
    previewProblemImport.mockResolvedValue(validReport);
  });

  it('requires preview before confirmation, then reports results and refreshes the table', async () => {
    const importedFlow = { id: 'flow-1' };
    confirmProblemImport.mockResolvedValue({
      report: { ...validReport, validRows: 0, importedRows: 1, readyToImport: false,
        rows: [{ rowNumber: 2, status: 'IMPORTED', issues: [] }] },
      flow: importedFlow,
    });
    const onImported = vi.fn();
    render(<ProblemExcelImport flowId="flow-1" version={4} onImported={onImported} />);

    fireEvent.click(screen.getByRole('button', { name: 'Import Excel' }));
    fireEvent.change(screen.getByLabelText('เลือกไฟล์ Excel'), {
      target: { files: [new File(['xlsx'], 'problems.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })] },
    });
    await screen.findByRole('button', { name: 'Preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByText(/พร้อมนำเข้า 1/);
    fireEvent.click(screen.getByRole('button', { name: 'ยืนยันนำเข้า' }));

    await screen.findByText(/นำเข้าสำเร็จ 1 แถว/);
    expect(confirmProblemImport).toHaveBeenCalledWith('flow-1', 4, rows);
    expect(onImported).toHaveBeenCalledWith(importedFlow);
  });

  it('shows row-numbered validation errors and blocks confirmation', async () => {
    previewProblemImport.mockResolvedValue({
      ...validReport,
      validRows: 0,
      failedRows: 1,
      readyToImport: false,
      rows: [{ rowNumber: 2, status: 'INVALID', issues: [{ field: 'weight', message: 'น้ำหนักต้องเป็นตัวเลข' }] }],
    });
    render(<ProblemExcelImport flowId="flow-1" version={4} onImported={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Import Excel' }));
    fireEvent.change(screen.getByLabelText('เลือกไฟล์ Excel'), {
      target: { files: [new File(['xlsx'], 'problems.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })] },
    });
    await screen.findByRole('button', { name: 'Preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));

    expect(await screen.findByText(/แถวที่ 2 \(weight\)/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'ยืนยันนำเข้า' }).disabled).toBe(true);
    expect(confirmProblemImport).not.toHaveBeenCalled();
  });

  it('lets the user choose a worksheet before previewing it', async () => {
    const worksheetData = [['Selected worksheet']];
    loadProblemWorkbook.mockResolvedValue([
      { sheet: 'Cover', data: [] },
      { sheet: 'Problems', data: worksheetData },
    ]);
    render(<ProblemExcelImport flowId="flow-1" version={4} onImported={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Import Excel' }));
    fireEvent.change(screen.getByLabelText('เลือกไฟล์ Excel'), {
      target: { files: [new File(['xlsx'], 'problems.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })] },
    });

    fireEvent.change(await screen.findByLabelText('เลือก worksheet'), { target: { value: 'Problems' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));

    await screen.findByText(/พร้อมนำเข้า 1/);
    expect(parseProblemWorksheet).toHaveBeenCalledWith(worksheetData);
    expect(previewProblemImport).toHaveBeenCalledWith('flow-1', 4, rows);
  });
});
