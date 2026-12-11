import { beforeEach, describe, expect, it, vi } from 'vitest';

const { readXlsxFile } = vi.hoisted(() => ({ readXlsxFile: vi.fn() }));
vi.mock('read-excel-file/browser', () => ({ default: readXlsxFile }));

import { loadProblemWorkbook, parseProblemWorksheet } from './problemExcel';

const HEADERS = ['ID', 'Problem Name', 'Category', 'Description', 'Frequency', 'Weight', 'Project ID'];

describe('parseProblemWorksheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks the workbook parser to keep numeric cell text exact', async () => {
    readXlsxFile.mockResolvedValue([]);

    await loadProblemWorkbook(new File(['xlsx'], 'problems.xlsx'));

    const options = readXlsxFile.mock.calls[0]?.[1] as { parseNumber: (value: string) => string };
    expect(options.parseNumber('1.234567890123456789')).toBe('1.234567890123456789');
  });

  it('maps required columns in order, ignores Excel IDs, skips blank rows, and preserves text decimals', () => {
    const parsed = parseProblemWorksheet([
      [''],
      HEADERS,
      ['EXCEL-123', 'Broken build', 'Quality', 'Build fails', '3', '1.234567890123456789', 'PRJ-A'],
      ['', '', '', '', '', '', ''],
    ]);

    expect(parsed.error).toBeNull();
    expect(parsed.rows).toEqual([{
      rowNumber: 3,
      problemName: 'Broken build',
      category: 'Quality',
      description: 'Build fails',
      frequency: '3',
      weight: '1.234567890123456789',
      projectId: 'PRJ-A',
    }]);
    expect(parsed.rows[0]).not.toHaveProperty('id');
  });

  it('rejects reordered or missing headers and empty data worksheets', () => {
    expect(parseProblemWorksheet([HEADERS.slice().reverse()]).error).toContain('หัวคอลัมน์ต้องเป็น');
    expect(parseProblemWorksheet([HEADERS]).error).toContain('ไม่มีแถวข้อมูล');
  });
});
