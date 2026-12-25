import type { ProblemImportReport, ProblemImportRow } from "./problemImportApi";

export function selectAllProblemImportRows(rows: ProblemImportRow[]): Set<number> {
  return new Set(rows.map((row) => row.rowNumber));
}

export function toggleProblemImportRow(
  selectedRowNumbers: Set<number>,
  rowNumber: number,
  selected: boolean
): Set<number> {
  const next = new Set(selectedRowNumbers);
  if (selected) next.add(rowNumber);
  else next.delete(rowNumber);
  return next;
}

export function selectedValidProblemImportRows(
  rows: ProblemImportRow[],
  selectedRowNumbers: Set<number>,
  report: ProblemImportReport | null
): ProblemImportRow[] {
  if (!report) return [];
  const exportableRowNumbers = new Set(
    report.rows
      .filter((row) => row.status === "VALID" || row.status === "IMPORTED")
      .map((row) => row.rowNumber)
  );
  return rows.filter(
    (row) => selectedRowNumbers.has(row.rowNumber) && exportableRowNumbers.has(row.rowNumber)
  );
}
