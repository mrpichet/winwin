import { download, request } from './client';
import type {
  ActionStatus,
  AnalysisData,
  AnalysisKind,
  ApprovalItem,
  AuditEntry,
  CarDetail,
  CarLevel,
  CarStatus,
  CostType,
  EvidenceInput,
  KpiCriteria,
  Priority,
  PriorityScore,
  ProblemCollection,
  SelectionView,
  SessionInfo,
  Settings,
  TransitionOption,
  Verdict,
  WorkflowEvidence,
} from './types';

/* ===================== Session ===================== */

/**
 * อ่านสถานะ session (และรับ cookie XSRF-TOKEN).
 * @returns ข้อมูล session
 */
export function getSession(): Promise<SessionInfo> {
  // Step 1: GET /session
  return request<SessionInfo>('/session', { cache: 'no-store' });
}

/**
 * ตั้งผู้กระทำ ("ทำงานในนามของ").
 * @param userId id ผู้ใช้
 * @returns ข้อมูล session ใหม่
 */
export function setActor(userId: string): Promise<SessionInfo> {
  // Step 1: PUT /session/actor
  return request<SessionInfo>('/session/actor', { method: 'PUT', body: { userId } });
}

/* ===================== CAR detail & mutations ===================== */

/** ข้อมูลฟิลด์หลักของ CAR (ใช้ร่วมกับ InfoTab). */
export interface CreateCarInput {
  carLevel: CarLevel | null;
  projectCode: string | null;
  carName: string;
  carOwnerId: string | null;
  team: string | null;
  process: string | null;
  priority: Priority;
  carCode: string | null;
  problemCollection: ProblemCollection;
  priorityScore: PriorityScore | null;
  relatedCarIds: string[];
  recurring: boolean;
}

/**
 * อ่านรายละเอียด CAR.
 * @param id id ของ CAR
 * @returns รายละเอียด
 */
export function getCar(id: string): Promise<CarDetail> {
  // Step 1: GET /cars/{id}
  return request<CarDetail>(`/cars/${encodeURIComponent(id)}`);
}

/**
 * ส่งคำขอแก้ไขที่ตอบ CarDetail.
 * @param id id ของ CAR
 * @param path path ย่อย
 * @param method HTTP method
 * @param body body
 * @returns รายละเอียดล่าสุด
 */
function mutate(id: string, path: string, method: 'POST' | 'PUT', body: unknown): Promise<CarDetail> {
  // Step 1: ต่อ path ใต้ /cars/{id}
  return request<CarDetail>(`/cars/${encodeURIComponent(id)}${path}`, { method, body });
}

/**
 * ลบข้อมูลย่อยของ CAR (ส่ง version เป็น query).
 * @param id id ของ CAR
 * @param path path ย่อย
 * @param version เวอร์ชันล่าสุด
 * @returns รายละเอียดล่าสุด
 */
function remove(id: string, path: string, version: number): Promise<CarDetail> {
  // Step 1: DELETE พร้อม ?version=
  return request<CarDetail>(`/cars/${encodeURIComponent(id)}${path}`, { method: 'DELETE', query: { version } });
}

/** ข้อมูลแก้ไขข้อมูลทั่วไป. */
export interface UpdateCarInput extends Omit<CreateCarInput, 'problemCollection'> {
  version: number;
  followUpDays: number | null;
}

/** API แก้ไข CAR ทั้งหมด (ทุกฟังก์ชันคืน CarDetail ล่าสุด). */
export const carApi = {
  /**
   * แก้ไขข้อมูลทั่วไป.
   * @param id id ของ CAR
   * @param input ข้อมูล
   * @returns รายละเอียด
   */
  update: (id: string, input: UpdateCarInput) => mutate(id, '', 'PUT', input),
  /**
   * อ่านตัวเลือกการเปลี่ยนสถานะ.
   * @param id id ของ CAR
   * @returns ตัวเลือก
   */
  transitions: (id: string) => request<TransitionOption[]>(`/cars/${encodeURIComponent(id)}/transitions`),
  /**
   * เปลี่ยนสถานะ.
   * @param id id ของ CAR
   * @param body คำขอ
   * @returns รายละเอียด
   */
  transition: (
    id: string,
    body: { version: number; target: CarStatus; reason?: string; expectedReviewDate?: string; evidence?: EvidenceInput[] },
  ) => mutate(id, '/transitions', 'POST', body),
  /**
   * เปิดรอบวิเคราะห์ใหม่.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param reason เหตุผล
   * @param reselectProblems เลือกปัญหาใหม่
   * @returns รายละเอียด
   */
  newRound: (id: string, version: number, reason: string, reselectProblems: boolean) =>
    mutate(id, '/rounds', 'POST', { version, reason, reselectProblems }),
  /**
   * เพิ่มหลักฐาน.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param evidence หลักฐาน
   * @returns รายละเอียด
   */
  addEvidence: (id: string, version: number, evidence: EvidenceInput) =>
    mutate(id, '/evidence', 'POST', { version, evidence }),
  /**
   * ลบหลักฐาน.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param evidenceId id หลักฐาน
   * @returns รายละเอียด
   */
  removeEvidence: (id: string, version: number, evidenceId: string) =>
    remove(id, `/evidence/${encodeURIComponent(evidenceId)}`, version),
  /**
   * บันทึกตัวชี้วัด (metricId ว่าง = เพิ่ม).
   * @param id id ของ CAR
   * @param metricId id ตัวชี้วัด
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  saveMetric: (id: string, metricId: string | null, body: Record<string, unknown> & { version: number }) =>
    metricId ? mutate(id, `/metrics/${encodeURIComponent(metricId)}`, 'PUT', body) : mutate(id, '/metrics', 'POST', body),
  /**
   * ลบตัวชี้วัด.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param metricId id ตัวชี้วัด
   * @returns รายละเอียด
   */
  deleteMetric: (id: string, version: number, metricId: string) =>
    remove(id, `/metrics/${encodeURIComponent(metricId)}`, version),
  /**
   * บันทึกบทเรียน.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param lessons ข้อความ
   * @returns รายละเอียด
   */
  lessons: (id: string, version: number, lessons: string) => mutate(id, '/lessons', 'PUT', { version, lessons }),
  /**
   * บันทึกต้นทุน.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param items รายการ
   * @returns รายละเอียด
   */
  costs: (
    id: string,
    version: number,
    items: { type: CostType; label: string; quantity: number; unitCost: number; actionId: string | null }[],
  ) => mutate(id, '/costs', 'PUT', { version, items }),
  /**
   * บันทึกผลตรวจการเกิดซ้ำ.
   * @param id id ของ CAR
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  recurrence: (
    id: string,
    body: { version: number; checkDate: string; recurred: boolean; note: string; evidenceUrl: string },
  ) => mutate(id, '/recurrence-checks', 'POST', body),
  /**
   * บันทึก Problem Collection.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param problemCollection ข้อมูล
   * @returns รายละเอียด
   */
  problemCollection: (id: string, version: number, problemCollection: ProblemCollection) =>
    mutate(id, '/problem-collection', 'PUT', { version, problemCollection }),
  /**
   * บันทึกปัญหาที่เสนอ (candidateId ว่าง = เพิ่ม).
   * @param id id ของ CAR
   * @param candidateId id
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  saveCandidate: (
    id: string,
    candidateId: string | null,
    body: { version: number; no?: number | null; category: string; description: string; frequency: number; weight: number | null; source: string },
  ) =>
    candidateId
      ? mutate(id, `/problem-candidates/${encodeURIComponent(candidateId)}`, 'PUT', body)
      : mutate(id, '/problem-candidates', 'POST', body),
  /**
   * ลบปัญหาที่เสนอ.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param candidateId id
   * @returns รายละเอียด
   */
  deleteCandidate: (id: string, version: number, candidateId: string) =>
    remove(id, `/problem-candidates/${encodeURIComponent(candidateId)}`, version),
  /**
   * นำเข้าปัญหาจาก CSV.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param csv เนื้อหา
   * @param replace แทนที่ทั้งหมด
   * @returns รายละเอียด
   */
  importCandidates: (id: string, version: number, csv: string, replace: boolean) =>
    mutate(id, '/problem-candidates/import', 'POST', { version, csv, replace }),
  /**
   * อ่านข้อมูลการคัดเลือกปัญหา.
   * @param id id ของ CAR
   * @returns ข้อมูล
   */
  selection: (id: string) => request<SelectionView>(`/cars/${encodeURIComponent(id)}/problem-selection`),
  /**
   * บันทึกการคัดเลือก.
   * @param id id ของ CAR
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  saveSelection: (
    id: string,
    body: { version: number; selectedCandidateIds: string[]; decisionSummary: string; rationale: string },
  ) => mutate(id, '/problem-selection', 'PUT', body),
  /**
   * อนุมัติการคัดเลือก.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param approvedDate วันที่อนุมัติ
   * @returns รายละเอียด
   */
  approveSelection: (id: string, version: number, approvedDate: string | null) =>
    mutate(id, '/problem-selection/approve', 'POST', { version, approvedDate }),
  /**
   * ส่งการคัดเลือกกลับแก้ไข.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param comment ความเห็น
   * @returns รายละเอียด
   */
  returnSelection: (id: string, version: number, comment: string) =>
    mutate(id, '/problem-selection/return', 'POST', { version, comment }),
  /**
   * บันทึกผลวิเคราะห์ (analysisId ว่าง = เพิ่ม).
   * @param id id ของ CAR
   * @param analysisId id
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  saveAnalysis: (
    id: string,
    analysisId: string | null,
    body: { version: number; kind: AnalysisKind; methodId: string; title: string; causeIds: string[]; data: AnalysisData },
  ) =>
    analysisId
      ? mutate(id, `/analyses/${encodeURIComponent(analysisId)}`, 'PUT', body)
      : mutate(id, '/analyses', 'POST', body),
  /**
   * ลบผลวิเคราะห์.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param analysisId id
   * @returns รายละเอียด
   */
  deleteAnalysis: (id: string, version: number, analysisId: string) =>
    remove(id, `/analyses/${encodeURIComponent(analysisId)}`, version),
  /**
   * บันทึกสาเหตุ (causeId ว่าง = เพิ่ม).
   * @param id id ของ CAR
   * @param causeId id
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  saveCause: (
    id: string,
    causeId: string | null,
    body: {
      version: number;
      description: string;
      category: string;
      methodIds: string[];
      analysisIds: string[];
      confidence: number | null;
      confidenceRationale: string;
    },
  ) => (causeId ? mutate(id, `/causes/${encodeURIComponent(causeId)}`, 'PUT', body) : mutate(id, '/causes', 'POST', body)),
  /**
   * แนบหลักฐานให้สาเหตุ.
   * @param id id ของ CAR
   * @param causeId id สาเหตุ
   * @param version เวอร์ชัน
   * @param evidence หลักฐาน
   * @returns รายละเอียด
   */
  addCauseEvidence: (id: string, causeId: string, version: number, evidence: EvidenceInput) =>
    mutate(id, `/causes/${encodeURIComponent(causeId)}/evidence`, 'POST', { version, evidence }),
  /**
   * ขอยืนยันสาเหตุ.
   * @param id id ของ CAR
   * @param causeId id สาเหตุ
   * @param version เวอร์ชัน
   * @returns รายละเอียด
   */
  requestCauseConfirmation: (id: string, causeId: string, version: number) =>
    mutate(id, `/causes/${encodeURIComponent(causeId)}/request-confirmation`, 'POST', { version }),
  /**
   * ยืนยันสาเหตุ.
   * @param id id ของ CAR
   * @param causeId id สาเหตุ
   * @param version เวอร์ชัน
   * @param comment ความเห็น
   * @returns รายละเอียด
   */
  confirmCause: (id: string, causeId: string, version: number, comment: string) =>
    mutate(id, `/causes/${encodeURIComponent(causeId)}/confirm`, 'POST', { version, comment }),
  /**
   * ส่งสาเหตุกลับ/ตัดออก.
   * @param id id ของ CAR
   * @param causeId id สาเหตุ
   * @param version เวอร์ชัน
   * @param comment ความเห็น
   * @param exclude ตัดออก
   * @returns รายละเอียด
   */
  returnCause: (id: string, causeId: string, version: number, comment: string, exclude: boolean) =>
    mutate(id, `/causes/${encodeURIComponent(causeId)}/return`, 'POST', { version, comment, exclude }),
  /**
   * บันทึกมาตรการ (actionId ว่าง = เพิ่ม).
   * @param id id ของ CAR
   * @param actionId id
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  saveAction: (
    id: string,
    actionId: string | null,
    body: {
      version: number;
      causeId: string;
      title: string;
      description: string;
      ownerId: string;
      dueDate: string | null;
      kpi: KpiCriteria;
      standardize: boolean;
    },
  ) =>
    actionId ? mutate(id, `/actions/${encodeURIComponent(actionId)}`, 'PUT', body) : mutate(id, '/actions', 'POST', body),
  /**
   * ลบมาตรการ.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param actionId id
   * @returns รายละเอียด
   */
  deleteAction: (id: string, version: number, actionId: string) =>
    remove(id, `/actions/${encodeURIComponent(actionId)}`, version),
  /**
   * อัปเดตความคืบหน้ามาตรการ.
   * @param id id ของ CAR
   * @param actionId id
   * @param version เวอร์ชัน
   * @param status สถานะใหม่
   * @returns รายละเอียด
   */
  progress: (id: string, actionId: string, version: number, status: ActionStatus) =>
    mutate(id, `/actions/${encodeURIComponent(actionId)}/progress`, 'POST', { version, status }),
  /**
   * ส่งแผนมาตรการกลับแก้ไข.
   * @param id id ของ CAR
   * @param version เวอร์ชัน
   * @param comment ความเห็น
   * @returns รายละเอียด
   */
  returnActionPlan: (id: string, version: number, comment: string) =>
    mutate(id, '/action-plan/return', 'POST', { version, comment }),
  /**
   * บันทึกผลวัดประสิทธิผล.
   * @param id id ของ CAR
   * @param actionId id มาตรการ
   * @param body ข้อมูล
   * @returns รายละเอียด
   */
  recordEffectiveness: (
    id: string,
    actionId: string,
    body: {
      version: number;
      measuredValue: number;
      sampleSize: number;
      dataSource: string;
      sameDefinition: boolean;
      comment: string;
      evidence: EvidenceInput[];
    },
  ) => mutate(id, `/actions/${encodeURIComponent(actionId)}/effectiveness-checks`, 'POST', body),
  /**
   * ทบทวนผลประสิทธิผล.
   * @param id id ของ CAR
   * @param checkId id ผลวัด
   * @param version เวอร์ชัน
   * @param verdict ผล
   * @param comment ความเห็น
   * @returns รายละเอียด
   */
  reviewEffectiveness: (id: string, checkId: string, version: number, verdict: Verdict, comment: string) =>
    mutate(id, `/effectiveness-checks/${encodeURIComponent(checkId)}/review`, 'POST', { version, verdict, comment }),
  /**
   * audit log ของ CAR.
   * @param id id ของ CAR
   * @returns รายการ
   */
  audit: (id: string) => request<AuditEntry[]>(`/cars/${encodeURIComponent(id)}/audit`),
  /**
   * หลักฐานการทำงานตาม workflow.
   * @param id id ของ CAR
   * @returns ข้อมูล
   */
  workflowEvidence: (id: string) => request<WorkflowEvidence>(`/cars/${encodeURIComponent(id)}/workflow-evidence`),
  /**
   * ส่งออกหลักฐาน workflow เป็น CSV.
   * @param id id ของ CAR
   * @returns Promise เมื่อดาวน์โหลดเสร็จ
   */
  exportWorkflowEvidence: (id: string) =>
    download(`/cars/${encodeURIComponent(id)}/workflow-evidence/export`, undefined, `workflow-evidence-${id}.csv`),
};

/* ===================== อนุมัติ/รายงาน ===================== */

/**
 * รายการรออนุมัติ.
 * @returns รายการ
 */
export function getApprovals(): Promise<ApprovalItem[]> {
  // Step 1: GET /approvals
  return request<ApprovalItem[]>('/approvals');
}

/* ===================== การตั้งค่า ===================== */

/**
 * อ่านการตั้งค่า.
 * @returns การตั้งค่า
 */
export function getSettings(): Promise<Settings> {
  // Step 1: GET /settings
  return request<Settings>('/settings');
}
