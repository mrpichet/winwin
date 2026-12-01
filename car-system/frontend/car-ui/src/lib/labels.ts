import type {
  ActionStatus,
  AnalysisKind,
  ApprovalType,
  CarLevel,
  CarStatus,
  CauseStatus,
  Channel,
  KpiComparator,
  Priority,
  Role,
  SelectionStatus,
  Verdict,
} from '../api/types';

/** ป้ายสถานะ CAR ภาษาไทย (ใช้แสดงผลเท่านั้น ไม่ใช่กฎ). */
export const STATUS_LABEL: Record<CarStatus, string> = {
  DRAFT: 'ร่าง',
  SUBMITTED: 'ส่งแล้ว',
  TRIAGED: 'คัดกรองแล้ว',
  ANALYZING: 'กำลังวิเคราะห์',
  CAUSE_CONFIRMED: 'ยืนยันสาเหตุแล้ว',
  ACTION_PLANNED: 'วางแผนมาตรการแล้ว',
  ACTION_APPROVED: 'อนุมัติมาตรการแล้ว',
  IN_PROGRESS: 'กำลังดำเนินการ',
  EFFECTIVENESS_CHECK: 'ตรวจประสิทธิผล',
  CLOSED: 'ปิดแล้ว',
  REJECTED: 'ไม่รับดำเนินการ',
  ON_HOLD: 'พักไว้',
};

/** ลำดับขั้นหลักของ workflow (สำหรับ Stepper). */
export const MAIN_FLOW: CarStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'TRIAGED',
  'ANALYZING',
  'CAUSE_CONFIRMED',
  'ACTION_PLANNED',
  'ACTION_APPROVED',
  'IN_PROGRESS',
  'EFFECTIVENESS_CHECK',
  'CLOSED',
];

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: 'ต่ำ',
  MEDIUM: 'ปานกลาง',
  HIGH: 'สูง',
  CRITICAL: 'วิกฤต',
};

export const LEVEL_LABEL: Record<CarLevel, string> = {
  ORGANIZATION: 'ระดับองค์กร',
  PROJECT: 'ระดับโครงการ',
};

export const ROLE_LABEL: Record<Role, string> = {
  REPORTER: 'ผู้รายงาน',
  ANALYST: 'ผู้วิเคราะห์',
  REVIEWER: 'ผู้ทบทวน',
  ACTION_OWNER: 'ผู้รับผิดชอบมาตรการ',
  ADMIN: 'ผู้ดูแลระบบ',
  EPG: 'EPG',
  PM: 'PM',
};

export const SELECTION_LABEL: Record<SelectionStatus, string> = {
  PENDING: 'รออนุมัติ',
  APPROVED: 'อนุมัติแล้ว',
  CHANGED_AFTER_APPROVAL: 'ข้อมูลเปลี่ยนหลังอนุมัติ',
};

export const CAUSE_LABEL: Record<CauseStatus, string> = {
  HYPOTHESIS: 'สมมติฐาน',
  PENDING_CONFIRMATION: 'รอยืนยัน',
  CONFIRMED: 'ยืนยันแล้ว',
  REJECTED: 'ตัดออก',
};

export const ACTION_LABEL: Record<ActionStatus, string> = {
  PLANNED: 'วางแผน',
  IN_PROGRESS: 'กำลังทำ',
  DONE: 'เสร็จแล้ว',
  VERIFIED_PASS: 'ตรวจผ่าน',
  VERIFIED_FAIL: 'ตรวจไม่ผ่าน',
  REPLANNED: 'วางแผนใหม่แล้ว',
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  PENDING: 'รอทบทวน',
  PASS: 'ผ่าน',
  FAIL: 'ไม่ผ่าน',
};

export const KIND_LABEL: Record<AnalysisKind, string> = {
  PARETO: 'Pareto',
  FMEA: 'FMEA',
  FISHBONE: 'Fishbone',
  FIVE_WHYS: '5 Whys',
  ODC: 'ODC',
  BOTTLENECK: 'Bottleneck',
  STATISTICS: 'สถิติ',
  EXTERNAL: 'ผลจากเครื่องมือภายนอก',
};

export const APPROVAL_LABEL: Record<ApprovalType, string> = {
  PROBLEM_SELECTION: 'อนุมัติการคัดเลือกปัญหา',
  CAUSE_CONFIRMATION: 'ยืนยันสาเหตุ',
  ACTION_PLAN: 'อนุมัติแผนมาตรการ',
  EFFECTIVENESS: 'ทบทวนผลประสิทธิผล',
  REJECT: 'คัดกรอง / ไม่รับดำเนินการ',
  REOPEN: 'พิจารณาเปิดใหม่',
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  UI: 'หน้าจอ',
  API: 'API',
  MCP: 'MCP (AI)',
  SYSTEM: 'ระบบ',
};

export const COMPARATOR_LABEL: Record<KpiComparator, string> = {
  LTE: '≤ (ไม่เกิน)',
  GTE: '≥ (ไม่น้อยกว่า)',
  LT: '< (น้อยกว่า)',
  GT: '> (มากกว่า)',
};

/**
 * ป้ายชื่อแบบปลอดภัยจากตาราง (คืนค่าเดิมถ้าไม่พบ).
 * @param table ตารางป้าย
 * @param key คีย์
 * @returns ป้าย
 */
export function label<K extends string>(table: Record<K, string>, key: K | null | undefined): string {
  // Step 1: ไม่มีค่า
  if (!key) {
    return '-';
  }
  // Step 2: หาในตาราง
  return table[key];
}
