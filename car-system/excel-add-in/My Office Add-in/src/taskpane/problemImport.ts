/* global Excel */

import type { ProblemImportRow } from "./problemImportApi";

export const IMPORT_HEADERS = [
  "ID",
  "Problem Name",
  "Category",
  "Description",
  "Frequency",
  "Weight",
  "Project ID",
] as const;

export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_COLUMNS = 50;

export type CarImportFieldKey =
  | "problemName"
  | "category"
  | "description"
  | "frequency"
  | "weight"
  | "projectId";

export interface CarImportFieldDef {
  key: CarImportFieldKey;
  label: string;
  required: boolean;
  aliases: readonly string[];
}

export const CAR_IMPORT_FIELDS: readonly CarImportFieldDef[] = [
  {
    key: "problemName",
    label: "Problem Name",
    required: true,
    aliases: ["problem name", "problem", "issue", "issue name", "title", "ชื่อปัญหา", "ปัญหา"],
  },
  {
    key: "category",
    label: "Category",
    required: false,
    aliases: ["category", "group", "type", "หมวดหมู่", "หมวด"],
  },
  {
    key: "description",
    label: "Description",
    required: false,
    aliases: ["description", "desc", "detail", "details", "รายละเอียด"],
  },
  {
    key: "frequency",
    label: "Frequency",
    required: true,
    aliases: ["frequency", "freq", "count", "qty", "ความถี่", "จำนวน", "จำนวนครั้ง"],
  },
  {
    key: "weight",
    label: "Weight",
    required: true,
    aliases: ["weight", "score", "impact", "น้ำหนัก", "คะแนน"],
  },
  {
    key: "projectId",
    label: "Project ID",
    required: false,
    aliases: ["project id", "project code", "project", "รหัสโครงการ", "โครงการ"],
  },
] as const;

export type ColumnMapping = Record<CarImportFieldKey, number | null>;

export interface WorksheetSnapshot {
  address: string;
  headers: string[];
  dataRows: { rowNumber: number; cells: string[] }[];
  error: string | null;
}

export interface WorksheetReadResult {
  address: string;
  rows: ProblemImportRow[];
  ignoredHeaders?: string[];
  error: string | null;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * จับคู่หัวคอลัมน์ใน Excel เข้ากับฟิลด์ของ CAR อัตโนมัติ (รองรับทั้งภาษาอังกฤษ/ไทย และไม่บังคับลำดับคอลัมน์).
 */
export function autoMatchColumns(headers: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    problemName: null,
    category: null,
    description: null,
    frequency: null,
    weight: null,
    projectId: null,
  };
  const usedIndices = new Set<number>();
  const normalized = headers.map(normalizeHeader);

  for (const field of CAR_IMPORT_FIELDS) {
    // 1. Exact alias match first
    let found = normalized.findIndex(
      (h, idx) => !usedIndices.has(idx) && h !== "" && field.aliases.includes(h)
    );
    // 2. Partial substring match fallback (e.g. "Problem Name (TH)")
    if (found < 0) {
      found = normalized.findIndex(
        (h, idx) =>
          !usedIndices.has(idx) &&
          h !== "" &&
          field.aliases.some((alias) => alias.length >= 4 && h.includes(alias))
      );
    }
    if (found >= 0) {
      mapping[field.key] = found;
      usedIndices.add(found);
    }
  }
  return mapping;
}

export function missingRequiredFields(mapping: ColumnMapping): CarImportFieldDef[] {
  return CAR_IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === null);
}

export function extractWorksheetSnapshot(values: unknown[][], address: string): WorksheetSnapshot {
  const start = /\$?([A-Z]{1,3})\$?(\d+)/i.exec(address);
  const startRow = start ? Number(start[2]) : 1;
  const headerIndex = values.findIndex((row) => row.some((value) => cellText(value).trim() !== ""));
  if (headerIndex < 0) {
    return { address, headers: [], dataRows: [], error: "Active worksheet has no header row." };
  }

  const headerRow = values[headerIndex] ?? [];
  // Trim trailing completely empty columns
  let colCount = headerRow.length;
  while (colCount > 0 && cellText(headerRow[colCount - 1]).trim() === "") {
    colCount -= 1;
  }
  if (colCount === 0) {
    return { address, headers: [], dataRows: [], error: "Active worksheet has no header row." };
  }
  if (colCount > MAX_IMPORT_COLUMNS) {
    return {
      address,
      headers: [],
      dataRows: [],
      error: `The active worksheet must contain no more than ${MAX_IMPORT_COLUMNS} columns.`,
    };
  }

  const headers = Array.from({ length: colCount }, (_, idx) => {
    const label = cellText(headerRow[idx]).trim();
    return label || `Column ${idx + 1}`;
  });

  const dataRows: { rowNumber: number; cells: string[] }[] = [];
  for (let index = headerIndex + 1; index < values.length; index += 1) {
    const rawRow = values[index] ?? [];
    const cells = Array.from({ length: colCount }, (_, idx) => cellText(rawRow[idx]));
    if (!cells.some((value) => value.trim() !== "")) continue;
    dataRows.push({ rowNumber: startRow + index, cells });
  }

  if (dataRows.length === 0) {
    return { address, headers, dataRows: [], error: "The active worksheet has no data rows." };
  }
  if (dataRows.length > MAX_IMPORT_ROWS) {
    return {
      address,
      headers,
      dataRows: [],
      error: `At most ${MAX_IMPORT_ROWS} rows can be sent at a time.`,
    };
  }
  return { address, headers, dataRows, error: null };
}

export function buildRowsFromMapping(
  snapshot: WorksheetSnapshot,
  mapping: ColumnMapping
): WorksheetReadResult {
  if (snapshot.error) {
    return { address: snapshot.address, rows: [], ignoredHeaders: [], error: snapshot.error };
  }
  const missing = missingRequiredFields(mapping);
  if (missing.length > 0) {
    return {
      address: snapshot.address,
      rows: [],
      ignoredHeaders: [],
      error: `Please map required column(s): ${missing.map((f) => f.label).join(", ")}.`,
    };
  }

  const usedIndices = new Set<number>(
    Object.values(mapping).filter((idx): idx is number => idx !== null)
  );
  const ignoredHeaders = snapshot.headers.filter((_, idx) => !usedIndices.has(idx));

  const cellOf = (cells: readonly string[], key: CarImportFieldKey): string => {
    const idx = mapping[key];
    return idx === null ? "" : (cells[idx] ?? "");
  };

  const rows: ProblemImportRow[] = [];
  for (const dataRow of snapshot.dataRows) {
    const problemName = cellOf(dataRow.cells, "problemName");
    const category = cellOf(dataRow.cells, "category");
    const description = cellOf(dataRow.cells, "description");
    const frequency = cellOf(dataRow.cells, "frequency");
    const weight = cellOf(dataRow.cells, "weight");
    const projectId = cellOf(dataRow.cells, "projectId");
    if (![problemName, category, description, frequency, weight, projectId].some((v) => v.trim())) {
      continue;
    }
    rows.push({
      rowNumber: dataRow.rowNumber,
      problemName,
      category,
      description,
      frequency,
      weight,
      projectId,
    });
  }

  if (rows.length === 0) {
    return {
      address: snapshot.address,
      rows: [],
      ignoredHeaders,
      error: "The active worksheet has no data rows in the mapped columns.",
    };
  }
  return { address: snapshot.address, rows, ignoredHeaders, error: null };
}

export function mapWorksheetValues(values: unknown[][], address: string): WorksheetReadResult {
  const snapshot = extractWorksheetSnapshot(values, address);
  if (snapshot.error) {
    return { address, rows: [], ignoredHeaders: [], error: snapshot.error };
  }
  const mapping = autoMatchColumns(snapshot.headers);
  return buildRowsFromMapping(snapshot, mapping);
}

export async function readActiveWorksheetSnapshot(): Promise<WorksheetSnapshot> {
  return Excel.run(async (context) => {
    const worksheet = context.workbook.worksheets.getActiveWorksheet();
    const range = worksheet.getUsedRange();
    range.load("address, rowCount, columnCount");
    await context.sync();
    if (range.rowCount > MAX_IMPORT_ROWS + 1 || range.columnCount > MAX_IMPORT_COLUMNS) {
      return {
        address: range.address,
        headers: [],
        dataRows: [],
        error: `The active worksheet must contain no more than ${MAX_IMPORT_ROWS} data rows and ${MAX_IMPORT_COLUMNS} columns.`,
      };
    }
    range.load("text");
    await context.sync();
    return extractWorksheetSnapshot(range.text, range.address);
  });
}

export async function readActiveWorksheetRows(): Promise<WorksheetReadResult> {
  const snapshot = await readActiveWorksheetSnapshot();
  if (snapshot.error) {
    return { address: snapshot.address, rows: [], ignoredHeaders: [], error: snapshot.error };
  }
  return buildRowsFromMapping(snapshot, autoMatchColumns(snapshot.headers));
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}
