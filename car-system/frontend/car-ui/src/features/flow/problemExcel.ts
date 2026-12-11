import readXlsxFile, { type Sheet } from 'read-excel-file/browser';

export const PROBLEM_IMPORT_HEADERS = [
  'ID',
  'Problem Name',
  'Category',
  'Description',
  'Frequency',
  'Weight',
  'Project ID',
] as const;

export interface ProblemImportRow {
  rowNumber: number;
  problemName: string;
  category: string;
  description: string;
  frequency: string;
  weight: string;
  projectId: string;
}

export type ProblemWorkbook = Sheet<string>[];

export interface ParsedProblemWorksheet {
  rows: ProblemImportRow[];
  error: string | null;
}

export async function loadProblemWorkbook(file: File): Promise<ProblemWorkbook> {
  return readXlsxFile<string>(file, { worker: false, parseNumber: (value) => value });
}

export function parseProblemWorksheet(data: Sheet<string>['data']): ParsedProblemWorksheet {
  const headerIndex = data.findIndex((row) => row.some((value) => cellText(value).trim() !== ''));
  if (headerIndex < 0) {
    return { rows: [], error: 'Worksheet นี้ไม่มีหัวคอลัมน์' };
  }

  const headerRow = data[headerIndex] ?? [];
  const header = PROBLEM_IMPORT_HEADERS.map((_, index) => cellText(headerRow[index]).trim().toLowerCase());
  if (header.some((value, index) => value !== PROBLEM_IMPORT_HEADERS[index]?.toLowerCase())) {
    return { rows: [], error: `หัวคอลัมน์ต้องเป็น ${PROBLEM_IMPORT_HEADERS.join(' | ')} ตามลำดับ` };
  }
  if (headerRow.slice(PROBLEM_IMPORT_HEADERS.length).some((value) => cellText(value).trim() !== '')) {
    return { rows: [], error: 'Worksheet ต้องมีเพียง 7 คอลัมน์ตามรูปแบบนำเข้า' };
  }

  const rows: ProblemImportRow[] = [];
  for (let index = headerIndex + 1; index < data.length; index += 1) {
    const values = PROBLEM_IMPORT_HEADERS.map((_, column) => cellText(data[index]?.[column]));
    const [, problemName, category, description, frequency, weight, projectId] = values;
    if (![problemName, category, description, frequency, weight, projectId].some((value) => value?.trim())) continue;
    rows.push({
      rowNumber: index + 1,
      problemName: problemName ?? '',
      category: category ?? '',
      description: description ?? '',
      frequency: frequency ?? '',
      weight: weight ?? '',
      projectId: projectId ?? '',
    });
  }
  if (rows.length === 0) {
    return { rows, error: 'Worksheet ไม่มีแถวข้อมูลสำหรับนำเข้า' };
  }
  if (rows.length > 500) {
    return { rows: [], error: 'นำเข้าได้ไม่เกิน 500 แถวต่อครั้ง' };
  }
  return { rows, error: null };
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}
