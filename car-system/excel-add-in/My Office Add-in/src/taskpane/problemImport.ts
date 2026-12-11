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

export interface WorksheetReadResult {
  address: string;
  rows: ProblemImportRow[];
  error: string | null;
}

export function mapWorksheetValues(values: unknown[][], address: string): WorksheetReadResult {
  const start = /\$?([A-Z]{1,3})\$?(\d+)/i.exec(address);
  const startRow = start ? Number(start[2]) : 1;
  const headerIndex = values.findIndex((row) => row.some((value) => cellText(value).trim() !== ""));
  if (headerIndex < 0) return { address, rows: [], error: "Active worksheet has no header row." };

  const headers = IMPORT_HEADERS.map((_, index) =>
    cellText(values[headerIndex]?.[index]).trim().toLowerCase()
  );
  if (headers.some((value, index) => value !== IMPORT_HEADERS[index]?.toLowerCase())) {
    return {
      address,
      rows: [],
      error: `Columns must be ${IMPORT_HEADERS.join(" | ")} in this exact order.`,
    };
  }
  if (
    (values[headerIndex]?.slice(IMPORT_HEADERS.length) ?? []).some(
      (value) => cellText(value).trim() !== ""
    )
  ) {
    return {
      address,
      rows: [],
      error: "The worksheet must contain only the seven import columns.",
    };
  }

  const rows: ProblemImportRow[] = [];
  for (let index = headerIndex + 1; index < values.length; index += 1) {
    const row = values[index] ?? [];
    const [problemName, category, description, frequency, weight, projectId] = row
      .slice(1, IMPORT_HEADERS.length)
      .map(cellText);
    if (
      ![problemName, category, description, frequency, weight, projectId].some((value) =>
        value.trim()
      )
    )
      continue;
    rows.push({
      rowNumber: startRow + index,
      problemName: problemName ?? "",
      category: category ?? "",
      description: description ?? "",
      frequency: frequency ?? "",
      weight: weight ?? "",
      projectId: projectId ?? "",
    });
  }
  if (rows.length === 0) return { address, rows, error: "The active worksheet has no data rows." };
  if (rows.length > 500)
    return { address, rows: [], error: "At most 500 rows can be sent at a time." };
  return { address, rows, error: null };
}

export async function readActiveWorksheetRows(): Promise<WorksheetReadResult> {
  return Excel.run(async (context) => {
    const worksheet = context.workbook.worksheets.getActiveWorksheet();
    const range = worksheet.getUsedRange();
    range.load("address, rowCount, columnCount");
    await context.sync();
    if (range.rowCount > 501 || range.columnCount > IMPORT_HEADERS.length) {
      return {
        address: range.address,
        rows: [],
        error: "The active worksheet must contain no more than 500 data rows and seven columns.",
      };
    }
    range.load("text");
    await context.sync();
    return mapWorksheetValues(range.text, range.address);
  });
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}
