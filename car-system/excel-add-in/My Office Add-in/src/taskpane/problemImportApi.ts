/* global document, fetch, Response */

const API_BASE = "/api/v1";
const CSRF_COOKIE = "XSRF-TOKEN";
const CSRF_HEADER = "X-XSRF-TOKEN";

export interface ProblemImportRow {
  rowNumber: number;
  problemName: string;
  category: string;
  description: string;
  frequency: string;
  weight: string;
  projectId: string;
  metricValue?: string | null;
  sourceFileName?: string | null;
  sourceSheetName?: string | null;
}

export interface ProblemImportIssue {
  field: string;
  message: string;
}

export interface ProblemImportRowResult {
  rowNumber: number;
  status: "VALID" | "INVALID" | "SKIPPED" | "IMPORTED";
  issues: ProblemImportIssue[];
}

export interface ProblemImportReport {
  totalRows: number;
  validRows: number;
  failedRows: number;
  skippedRows: number;
  importedRows: number;
  readyToImport: boolean;
  globalErrors: string[];
  rows: ProblemImportRowResult[];
}

export interface FlowListItem {
  id: string;
  code: string;
  title: string;
  version: number;
  canEdit: boolean;
}

export interface SessionInfo {
  actor: { id: string; name: string } | null;
  users: { id: string; name: string; active: boolean }[];
}

export interface ImportOutcome {
  report: ProblemImportReport;
  flow: unknown | null;
}

export class ImportValidationError extends Error {
  readonly report: ProblemImportReport;

  constructor(report: ProblemImportReport) {
    super("Import validation failed. Review the row errors and preview again.");
    this.name = "ImportValidationError";
    this.report = report;
  }
}

export function problemImportSummary(report: ProblemImportReport, imported: boolean): string {
  return imported
    ? `${report.importedRows} imported · ${report.failedRows} failed · ${report.skippedRows} blank rows skipped`
    : `${report.totalRows} rows · ${report.validRows} valid · ${report.failedRows} failed · ${report.skippedRows} blank rows skipped`;
}

export function problemImportRowErrors(report: ProblemImportReport): string[] {
  return report.rows
    .filter((row) => row.status === "INVALID")
    .flatMap((row) =>
      row.issues.map((issue) => `Row ${row.rowNumber} (${issue.field}): ${issue.message}`)
    );
}

function csrfToken(): string | null {
  for (const part of document.cookie.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === CSRF_COOKIE) return decodeURIComponent(value.join("="));
  }
  return null;
}

async function request<T>(
  path: string,
  method: "GET" | "POST" | "PUT" = "GET",
  body?: unknown
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", "X-Client-Channel": "API" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const token = csrfToken();
    if (token) headers[CSRF_HEADER] = token;
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "same-origin",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach CAR. Check the CAR connection and reload the task pane.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 422 && isImportOutcome(data)) {
      throw new ImportValidationError(data.report);
    }
    const detail =
      typeof data === "object" && data !== null && "detail" in data
        ? String(data.detail)
        : `CAR request failed (${response.status}).`;
    throw new Error(
      response.status === 401 || response.status === 403
        ? `${detail} Check the selected actor/session and reload the task pane.`
        : detail
    );
  }
  return data as T;
}

function isImportOutcome(value: unknown): value is ImportOutcome {
  if (typeof value !== "object" || value === null || !("report" in value)) return false;
  const report = value.report;
  return typeof report === "object" && report !== null && "rows" in report;
}

export function getSession(): Promise<SessionInfo> {
  return request<SessionInfo>("/session");
}

export function setActor(userId: string): Promise<SessionInfo> {
  return request<SessionInfo>("/session/actor", "PUT", { userId });
}

export function listFlows(): Promise<FlowListItem[]> {
  return request<FlowListItem[]>("/flows");
}

export function previewProblemImport(
  flowId: string,
  version: number,
  rows: ProblemImportRow[],
  source?: { sourceFileName?: string | null; sourceSheetName?: string | null }
): Promise<ProblemImportReport> {
  return request(`/flows/${encodeURIComponent(flowId)}/problems/import/preview`, "POST", {
    version,
    rows,
    ...(source?.sourceFileName ? { sourceFileName: source.sourceFileName } : {}),
    ...(source?.sourceSheetName ? { sourceSheetName: source.sourceSheetName } : {}),
  });
}

export function confirmProblemImport(
  flowId: string,
  version: number,
  rows: ProblemImportRow[],
  source?: { sourceFileName?: string | null; sourceSheetName?: string | null }
): Promise<ImportOutcome> {
  return request(`/flows/${encodeURIComponent(flowId)}/problems/import`, "POST", {
    version,
    rows,
    ...(source?.sourceFileName ? { sourceFileName: source.sourceFileName } : {}),
    ...(source?.sourceSheetName ? { sourceSheetName: source.sourceSheetName } : {}),
  });
}
