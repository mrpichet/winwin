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
  | "metricValue"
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
    key: "metricValue",
    label: "Metric Value",
    required: false,
    aliases: ["metric value", "metric_value", "metric", "ค่าตัวชี้วัด", "ตัวชี้วัด"],
  },
  {
    key: "projectId",
    label: "Project ID",
    required: false,
    aliases: ["project id", "project code", "project", "รหัสโครงการ", "โครงการ"],
  },
] as const;

export type ColumnMapping = Record<CarImportFieldKey, number | null>;

export interface MergedAreaRect {
  rowIndex: number;
  columnIndex: number;
  rowCount: number;
  columnCount: number;
}

export interface WorksheetSnapshot {
  address: string;
  headers: string[];
  dataRows: { rowNumber: number; cells: string[] }[];
  sourceFileName?: string | null;
  sourceSheetName?: string | null;
  error: string | null;
}

export interface WorksheetReadResult {
  address: string;
  rows: ProblemImportRow[];
  ignoredHeaders?: string[];
  sourceFileName?: string | null;
  sourceSheetName?: string | null;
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
    metricValue: null,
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

/**
 * ขยายค่าของเซลล์ที่ผสาน (Merged Cells) ในหน่วยความจำโดยไม่แก้ไขแผ่นงาน Excel ต้นฉบับ:
 * - ผสานแนวตั้ง (เช่น Category ผสานหลายแถว): คัดลอกค่าบนซ้ายลงทุกแถวในคอลัมน์ซ้ายสุดของช่วงนั้น
 * - ผสานแนวนอน (เช่น หัวคอลัมน์หรือข้อมูลข้าม 2 คอลัมน์): เก็บค่าไว้เฉพาะคอลัมน์ซ้ายสุดและปล่อยคอลัมน์ล้นว่างไว้
 */
export function expandMergedCellsInMemory(
  values: readonly (readonly unknown[])[],
  baseRowIndex: number,
  baseColIndex: number,
  mergedAreas: readonly MergedAreaRect[]
): { grid: unknown[][]; mergedHeaderOverflowCols: Set<number> } {
  const grid: unknown[][] = values.map((row) => [...row]);
  const mergedHeaderOverflowCols = new Set<number>();
  if (grid.length === 0 || mergedAreas.length === 0) {
    return { grid, mergedHeaderOverflowCols };
  }

  const headerIndex = grid.findIndex((row) => row.some((value) => cellText(value).trim() !== ""));

  for (const area of mergedAreas) {
    if (area.rowCount <= 0 || area.columnCount <= 0) continue;
    const relRowStart = area.rowIndex - baseRowIndex;
    const relColStart = area.columnIndex - baseColIndex;
    const relRowEnd = Math.min(grid.length - 1, relRowStart + area.rowCount - 1);

    if (relRowStart < 0 || relRowStart >= grid.length || relColStart < 0) continue;
    const topLeftRow = grid[relRowStart];
    if (!topLeftRow || relColStart >= topLeftRow.length) continue;

    const topLeftValue = topLeftRow[relColStart];
    const relColEnd = Math.min(topLeftRow.length - 1, relColStart + area.columnCount - 1);

    // 1. บันทึกคอลัมน์ล้นของหัวตารางที่ผสานแนวนอน เพื่อให้ตัวจับคู่คอลัมน์ข้ามอย่างปลอดภัย
    if (headerIndex >= 0 && relRowStart <= headerIndex && relRowEnd >= headerIndex && relColEnd > relColStart) {
      for (let c = relColStart + 1; c <= relColEnd; c += 1) {
        mergedHeaderOverflowCols.add(c);
        if (grid[headerIndex] && c < grid[headerIndex].length) {
          grid[headerIndex][c] = "";
        }
      }
    }

    // 2. คัดลอกค่าบนซ้ายลงทุกแถวในคอลัมน์ซ้ายสุด (รองรับ Category หรือฟิลด์ที่ผสานแนวตั้งหลายแถว)
    //    และไม่คัดลอกซ้ำไปคอลัมน์ล้นด้านขวาเพื่อป้องกันการสร้างคอลัมน์/แถวซ้ำ
    for (let r = relRowStart + 1; r <= relRowEnd; r += 1) {
      const targetRow = grid[r];
      if (!targetRow || relColStart >= targetRow.length) continue;
      if (r === headerIndex) {
        targetRow[relColStart] = topLeftValue;
      } else if (headerIndex < 0 || r > headerIndex) {
        targetRow[relColStart] = topLeftValue;
      }
      for (let c = relColStart + 1; c <= relColEnd && c < targetRow.length; c += 1) {
        targetRow[c] = "";
      }
    }
  }

  return { grid, mergedHeaderOverflowCols };
}

export function extractWorksheetSnapshot(
  values: unknown[][],
  address: string,
  mergedHeaderOverflowCols: ReadonlySet<number> = new Set()
): WorksheetSnapshot {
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
    if (mergedHeaderOverflowCols.has(idx)) return "";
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
  const ignoredHeaders = snapshot.headers.filter((h, idx) => !usedIndices.has(idx) && h.trim() !== "");

  const cellOf = (cells: readonly string[], key: CarImportFieldKey): string => {
    const idx = mapping[key];
    return idx === null ? "" : (cells[idx] ?? "");
  };

  const formatMetricValue = (raw: string): string | null => {
    const trimmed = raw.trim().replace(/,/g, "");
    if (!trimmed) return null;
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) return null;
    return (Math.round(numeric * 1000) / 1000).toFixed(3);
  };

  const rows: ProblemImportRow[] = [];
  for (const dataRow of snapshot.dataRows) {
    const problemName = cellOf(dataRow.cells, "problemName");
    const category = cellOf(dataRow.cells, "category");
    const description = cellOf(dataRow.cells, "description");
    const frequency = cellOf(dataRow.cells, "frequency");
    const weight = cellOf(dataRow.cells, "weight");
    const projectId = cellOf(dataRow.cells, "projectId");
    const rawMetric = cellOf(dataRow.cells, "metricValue");
    if (![problemName, category, description, frequency, weight, projectId, rawMetric].some((v) => v.trim())) {
      continue;
    }

    const row: ProblemImportRow = {
      rowNumber: dataRow.rowNumber,
      problemName,
      category,
      description,
      frequency,
      weight,
      projectId,
      ...(mapping.metricValue !== null ? { metricValue: formatMetricValue(rawMetric) } : {}),
      ...(snapshot.sourceFileName ? { sourceFileName: snapshot.sourceFileName } : {}),
      ...(snapshot.sourceSheetName ? { sourceSheetName: snapshot.sourceSheetName } : {}),
    };

    // Merge duplicate blank-Category row within the same worksheet
    const normName = problemName.trim().toLowerCase();
    const normProj = projectId.trim().toLowerCase();
    const rowCatBlank = category.trim() === "";
    const existingIdx = normName
      ? rows.findIndex(
          (prev) =>
            prev.problemName.trim().toLowerCase() === normName &&
            prev.projectId.trim().toLowerCase() === normProj &&
            (prev.category.trim() === "") !== rowCatBlank
        )
      : -1;

    if (existingIdx >= 0) {
      const prev = rows[existingIdx];
      rows[existingIdx] = {
        ...prev,
        category: !rowCatBlank ? category : prev.category,
        description: description.trim() ? description : prev.description,
        frequency: frequency.trim() ? frequency : prev.frequency,
        weight: weight.trim() ? weight : prev.weight,
        ...(row.metricValue !== undefined
          ? { metricValue: row.metricValue ?? prev.metricValue ?? null }
          : {}),
      };
    } else {
      rows.push(row);
    }
  }

  if (rows.length === 0) {
    return {
      address: snapshot.address,
      rows: [],
      ignoredHeaders,
      error: "The active worksheet has no data rows in the mapped columns.",
    };
  }
  return {
    address: snapshot.address,
    rows,
    ignoredHeaders,
    sourceFileName: snapshot.sourceFileName ?? null,
    sourceSheetName: snapshot.sourceSheetName ?? null,
    error: null,
  };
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
    const workbook = context.workbook;
    const worksheet = workbook.worksheets.getActiveWorksheet();
    const range = worksheet.getUsedRange();
    range.load("address, rowCount, columnCount, rowIndex, columnIndex");
    if (typeof worksheet.load === "function") {
      worksheet.load("name");
    }
    if (typeof workbook.load === "function") {
      workbook.load("name");
    }
    await context.sync();
    const sourceFileName =
      typeof workbook.name === "string" && workbook.name.trim() !== ""
        ? workbook.name.trim()
        : null;
    const sourceSheetName =
      typeof worksheet.name === "string" && worksheet.name.trim() !== ""
        ? worksheet.name.trim()
        : null;
    if (range.rowCount > MAX_IMPORT_ROWS + 1 || range.columnCount > MAX_IMPORT_COLUMNS) {
      return {
        address: range.address,
        headers: [],
        dataRows: [],
        sourceFileName,
        sourceSheetName,
        error: `The active worksheet must contain no more than ${MAX_IMPORT_ROWS} data rows and ${MAX_IMPORT_COLUMNS} columns.`,
      };
    }
    range.load("text");
    await context.sync();

    const mergedAreas = await readMergedAreasSafely(context, range);
    const baseRowIndex = typeof range.rowIndex === "number" ? range.rowIndex : 0;
    const baseColIndex = typeof range.columnIndex === "number" ? range.columnIndex : 0;
    const { grid, mergedHeaderOverflowCols } = expandMergedCellsInMemory(
      range.text,
      baseRowIndex,
      baseColIndex,
      mergedAreas
    );
    const snap = extractWorksheetSnapshot(grid, range.address, mergedHeaderOverflowCols);
    return { ...snap, sourceFileName, sourceSheetName };
  });
}

async function readMergedAreasSafely(
  context: Excel.RequestContext,
  range: Excel.Range
): Promise<MergedAreaRect[]> {
  try {
    const maybeRange = range as Excel.Range & {
      getMergedAreasOrNullObject?: () => Excel.RangeAreas;
      getMergedAreas?: () => Excel.RangeAreas;
    };
    if (typeof maybeRange.getMergedAreasOrNullObject === "function") {
      const merged = maybeRange.getMergedAreasOrNullObject();
      merged.load("isNullObject");
      merged.areas.load("items/rowIndex, items/columnIndex, items/rowCount, items/columnCount");
      await context.sync();
      if (merged.isNullObject || !Array.isArray(merged.areas?.items)) {
        return [];
      }
      return merged.areas.items.map((a) => ({
        rowIndex: a.rowIndex,
        columnIndex: a.columnIndex,
        rowCount: a.rowCount,
        columnCount: a.columnCount,
      }));
    }
    if (typeof maybeRange.getMergedAreas === "function") {
      const merged = maybeRange.getMergedAreas();
      merged.areas.load("items/rowIndex, items/columnIndex, items/rowCount, items/columnCount");
      await context.sync();
      if (!Array.isArray(merged.areas?.items)) {
        return [];
      }
      return merged.areas.items.map((a) => ({
        rowIndex: a.rowIndex,
        columnIndex: a.columnIndex,
        rowCount: a.rowCount,
        columnCount: a.columnCount,
      }));
    }
  } catch {
    // Office.js throws ItemNotFound when no merged cells exist in the range — treat as empty.
    return [];
  }
  return [];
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
