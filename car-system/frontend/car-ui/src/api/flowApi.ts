import { request } from './client';
import type {
  ConfirmedCause,
  FlowAction,
  FlowDetail,
  FlowListItem,
  FlowProblem,
  MeasureInput,
  ProblemGroup,
  RootCauseAnalysis,
  RootCauseMethod,
  ScopeInput,
  Technique,
} from './flowTypes';

const BASE = '/flows';

export interface ProblemImportRow {
  rowNumber: number;
  problemName: string;
  category: string;
  description: string;
  frequency: string;
  weight: string;
  projectId: string;
}

export interface ProblemImportIssue {
  field: string;
  message: string;
}

export interface ProblemImportRowResult {
  rowNumber: number;
  status: 'VALID' | 'INVALID' | 'SKIPPED' | 'IMPORTED';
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

export interface ProblemImportOutcome {
  report: ProblemImportReport;
  flow: FlowDetail | null;
}

/**
 * path ของ flow (encode id เพื่อกัน path injection).
 * @param id รหัส flow
 * @param rest ส่วนต่อท้าย
 * @returns path
 */
function path(id: string, rest = ''): string {
  // Step 1: encode รหัสก่อนต่อ path
  return `${BASE}/${encodeURIComponent(id)}${rest}`;
}

/**
 * รายการ CAR Flow ที่ผู้ใช้มีสิทธิ์ดู.
 * @param signal สัญญาณยกเลิก
 * @returns รายการ
 */
export function listFlows(signal?: AbortSignal): Promise<FlowListItem[]> {
  // Step 1: GET /flows
  return request<FlowListItem[]>(BASE, signal ? { signal } : {});
}

/** ลบ CAR Flow หลังผู้ใช้ยืนยัน โดยส่ง version ป้องกันการลบข้อมูลที่ถูกแก้ไขระหว่างรอ. */
export async function deleteFlow(id: string, version: number): Promise<void> {
  await request<unknown>(path(id), { method: 'DELETE', query: { version } });
}

/**
 * รายละเอียด CAR Flow.
 * @param id รหัส
 * @param signal สัญญาณยกเลิก
 * @returns รายละเอียด
 */
export function getFlow(id: string, signal?: AbortSignal): Promise<FlowDetail> {
  // Step 1: GET /flows/{id}
  return request<FlowDetail>(path(id), signal ? { signal } : {});
}

/**
 * ขั้นที่ 1: สร้าง CAR Flow (backend ดึงปัญหาในขอบเขตมาให้).
 * @param input ขอบเขตและเทคนิค
 * @returns รายละเอียด
 */
export function createFlow(input: ScopeInput): Promise<FlowDetail> {
  // Step 1: POST /flows
  return request<FlowDetail>(BASE, { method: 'POST', body: input });
}

/**
 * ขั้นที่ 1: แก้ไขขอบเขต.
 * @param id รหัส
 * @param version version ที่เห็น
 * @param input ขอบเขต
 * @returns รายละเอียด
 */
export function saveScope(id: string, version: number, input: ScopeInput): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/scope
  return request<FlowDetail>(path(id, '/scope'), { method: 'PUT', body: { ...input, version } });
}

/**
 * ขั้นที่ 2: บันทึกตารางปัญหาและลำดับคอลัมน์.
 * @param id รหัส
 * @param version version
 * @param problems ปัญหา
 * @param columnOrder ลำดับคอลัมน์
 * @returns รายละเอียด
 */
export function saveProblems(id: string, version: number, problems: FlowProblem[], columnOrder: string[]): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/problems
  return request<FlowDetail>(path(id, '/problems'), { method: 'PUT', body: { version, problems, columnOrder } });
}

export function previewProblemImport(
  id: string,
  version: number,
  rows: ProblemImportRow[],
): Promise<ProblemImportReport> {
  return request<ProblemImportReport>(path(id, '/problems/import/preview'), {
    method: 'POST',
    body: { version, rows },
  });
}

export function confirmProblemImport(
  id: string,
  version: number,
  rows: ProblemImportRow[],
): Promise<ProblemImportOutcome> {
  return request<ProblemImportOutcome>(path(id, '/problems/import'), {
    method: 'POST',
    body: { version, rows },
  });
}

/**
 * ขั้นที่ 3: ขอข้อเสนอการจัดกลุ่ม (ไม่บันทึก).
 * @param id รหัส
 * @returns กลุ่มที่ระบบเสนอ
 */
export function suggestGroups(id: string): Promise<ProblemGroup[]> {
  // Step 1: POST /flows/{id}/groups/suggest
  return request<ProblemGroup[]>(path(id, '/groups/suggest'), { method: 'POST' });
}

/**
 * ขั้นที่ 3: บันทึกกลุ่ม.
 * @param id รหัส
 * @param version version
 * @param groups กลุ่ม
 * @returns รายละเอียด
 */
export function saveGroups(id: string, version: number, groups: ProblemGroup[]): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/groups
  return request<FlowDetail>(path(id, '/groups'), { method: 'PUT', body: { version, groups } });
}

/**
 * ขั้นที่ 4: บันทึกเทคนิค alpha และน้ำหนัก.
 * @param id รหัส
 * @param version version
 * @param technique เทคนิค
 * @param alpha alpha
 * @param weights น้ำหนักต่อหมวด
 * @returns รายละเอียด
 */
export function saveCalculation(
  id: string,
  version: number,
  technique: Technique,
  alpha: number,
  weights: Record<string, number>,
): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/calculation
  return request<FlowDetail>(path(id, '/calculation'), { method: 'PUT', body: { version, technique, alpha, weights } });
}

/**
 * ขั้นที่ 5: เลือกปัญหา.
 * @param id รหัส
 * @param version version
 * @param groupIds หมวดที่เลือกตามลำดับดำเนินการ
 * @param reason เหตุผล (บังคับเมื่อไม่ตามผล)
 * @returns รายละเอียด
 */
export function saveSelection(id: string, version: number, groupIds: string[], reason: string | null): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/selection
  return request<FlowDetail>(path(id, '/selection'), { method: 'PUT', body: { version, groupIds, reason } });
}

/**
 * ขั้นที่ 6: ให้ระบบสร้างสาเหตุราก.
 * @param id รหัส
 * @param version version
 * @param method วิธี
 * @param useLlm ขอใช้ LLM
 * @param llmConsent ยินยอมส่งข้อมูลให้ LLM
 * @returns รายละเอียด
 */
export function generateRootCause(
  id: string,
  version: number,
  method: RootCauseMethod,
  useLlm: boolean,
  llmConsent: boolean,
): Promise<FlowDetail> {
  // Step 1: POST /flows/{id}/root-cause/generate
  return request<FlowDetail>(path(id, '/root-cause/generate'), { method: 'POST', body: { version, method, useLlm, llmConsent } });
}

/**
 * ขั้นที่ 6: บันทึกผลที่ผู้ใช้แก้ไข.
 * @param id รหัส
 * @param version version
 * @param analysis ผลวิเคราะห์
 * @returns รายละเอียด
 */
export function saveRootCause(id: string, version: number, analysis: RootCauseAnalysis): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/root-cause
  return request<FlowDetail>(path(id, '/root-cause'), { method: 'PUT', body: { version, analysis } });
}

/**
 * ขั้นที่ 6: Reset กลับเป็นค่าที่ระบบสร้าง.
 * @param id รหัส
 * @param version version
 * @returns รายละเอียด
 */
export function resetRootCause(id: string, version: number): Promise<FlowDetail> {
  // Step 1: POST /flows/{id}/root-cause/reset
  return request<FlowDetail>(path(id, '/root-cause/reset'), { method: 'POST', body: { version } });
}

/**
 * ขั้นที่ 7: ยืนยันสาเหตุ.
 * @param id รหัส
 * @param version version
 * @param causes สาเหตุ
 * @returns รายละเอียด
 */
export function saveCauses(id: string, version: number, causes: ConfirmedCause[]): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/causes
  return request<FlowDetail>(path(id, '/causes'), { method: 'PUT', body: { version, causes } });
}

/**
 * ขั้นที่ 8: บันทึกมาตรการ.
 * @param id รหัส
 * @param version version
 * @param actions มาตรการ
 * @param confirm ยืนยันชุดมาตรการ
 * @returns รายละเอียด
 */
export function saveActions(id: string, version: number, actions: FlowAction[], confirm: boolean): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/actions
  return request<FlowDetail>(path(id, '/actions'), { method: 'PUT', body: { version, actions, confirm } });
}

/**
 * ขั้นที่ 9: บันทึกผลประสิทธิผล.
 * @param id รหัส
 * @param version version
 * @param measures ตัวชี้วัด
 * @param checkedOn วันที่ตรวจ
 * @param conclusion สรุป
 * @returns รายละเอียด
 */
export function saveEffectiveness(
  id: string,
  version: number,
  measures: MeasureInput[],
  checkedOn: string | null,
  conclusion: string | null,
): Promise<FlowDetail> {
  // Step 1: PUT /flows/{id}/effectiveness
  return request<FlowDetail>(path(id, '/effectiveness'), { method: 'PUT', body: { version, measures, checkedOn, conclusion } });
}
