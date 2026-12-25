/*
 * ชนิดข้อมูลของ CAR Flow (/api/v1/flows) — ตรงกับ DTO ฝั่ง backend
 * (car.api.dto.FlowDtos, car.domain.flow.*, car.application.flow.FlowViews).
 * วันที่เป็นสตริง ISO (yyyy-MM-dd), เวลาเป็น ISO-8601 offset.
 */
import type { CarLevel } from './types';

/** วิธีกำหนดขอบเขต (ScopeMode) */
export type ScopeMode = 'PROJECTS' | 'DATE_RANGE';
/** เทคนิคขั้นที่ 4 (Technique) */
export type Technique = 'PARETO' | 'HYPOTHESIS';
/** ที่มาของกลุ่ม (GroupOrigin) */
export type GroupOrigin = 'SYSTEM' | 'USER';
/** ประเภทสาเหตุที่ยืนยัน (CauseKind) */
export type CauseKind = 'OCCURRENCE' | 'ESCAPE';
/** วิธีวิเคราะห์สาเหตุ (RootCauseMethodType) */
export type RootCauseMethod = 'FISHBONE' | 'FIVE_WHYS' | 'FMEA';
/** ที่มาของรายการสาเหตุ (ItemSource) */
export type ItemSource = 'SYSTEM_RULE' | 'SYSTEM_LLM' | 'USER_EDITED' | 'USER_ADDED';
/** กิ่ง 6M ของ Fishbone (FishboneCategory) */
export type FishboneCategory = 'MAN' | 'MACHINE' | 'METHOD' | 'MATERIAL' | 'MEASUREMENT' | 'ENVIRONMENT';

/** ขอบเขต (FlowScope) */
export interface FlowScope {
  level: CarLevel;
  mode: ScopeMode;
  projectCodes: string[];
  from: string | null;
  to: string | null;
}

/** ปัญหาในตาราง (FlowProblem) */
export interface FlowProblem {
  id: string;
  name: string;
  category: string;
  projectCode: string;
  projectId?: string;
  description: string | null;
  frequency: number;
  weight: number | string;
  metricValue?: number | string | null;
  sourceFileName?: string | null;
  sourceSheetName?: string | null;
}

/** กลุ่มปัญหา (ProblemGroup) */
export interface ProblemGroup {
  id: string;
  name: string;
  problemIds: string[];
  origin: GroupOrigin;
}

/** คะแนนต่อหมวด (CategoryScore) */
export interface CategoryScore {
  groupId: string;
  name: string;
  frequency: number;
  weight: number;
  score: number;
}

/** จุดของ Pareto (ParetoPoint) */
export interface ParetoPoint {
  groupId: string;
  name: string;
  frequency: number;
  weight: number;
  score: number;
  percent: number;
  cumulativePercent: number;
  vitalFew: boolean;
}

/** ผล Pareto (ParetoAnalysis) */
export interface ParetoAnalysis {
  points: ParetoPoint[];
  totalScore: number;
  threshold: number;
  message: string | null;
}

/** แถวของ chi-square (ChiSquareRow) */
export interface ChiSquareRow {
  groupId: string;
  name: string;
  observed: number;
  expected: number;
  residual: number;
  significant: boolean;
}

/** ผล chi-square goodness-of-fit (ChiSquareResult) */
export interface ChiSquareResult {
  alpha: number;
  rows: ChiSquareRow[];
  chiSquare: number | null;
  degreesOfFreedom: number;
  pValue: number | null;
  criticalResidual: number;
  rejectH0: boolean;
  testable: boolean;
  conclusion: string;
  warnings: string[];
}

/** ผลขั้นที่ 4 (FlowAnalysis) */
export interface FlowAnalysis {
  technique: Technique;
  scores: CategoryScore[];
  pareto: ParetoAnalysis | null;
  chiSquare: ChiSquareResult | null;
  recommendedGroupId: string | null;
  recommendationReason: string | null;
}

/** การเลือกปัญหา (FlowSelection) */
export interface FlowSelection {
  groupIds?: string[];
  /** กลุ่มแรกที่เลือกเพื่อรองรับข้อมูล flow รุ่นเดิม */
  groupId?: string;
  recommendedGroupId: string | null;
  followsResult: boolean;
  reason: string | null;
}

/** รายการสาเหตุแบบเรียบ (RootCauseItemDto) — ช่องที่ไม่เกี่ยวกับวิธีเป็น null */
export interface RootCauseItem {
  id: string;
  source: ItemSource | null;
  category: FishboneCategory | null;
  cause: string | null;
  level: number | null;
  question: string | null;
  answer: string | null;
  failureMode: string | null;
  effect: string | null;
  severity: number | null;
  occurrence: number | null;
  detection: number | null;
  rpn: number | null;
}

/** ผลวิเคราะห์สาเหตุ (RootCauseDto) */
export interface RootCauseAnalysis {
  method: RootCauseMethod;
  items: RootCauseItem[];
}

/** สถานะขั้นที่ 6 (RootCauseStateDto) */
export interface RootCauseState {
  system: RootCauseAnalysis | null;
  current: RootCauseAnalysis | null;
  generator: ItemSource | null;
  note: string | null;
  generatedAt: string | null;
}

/** สาเหตุที่ยืนยัน (ConfirmedCause) */
export interface ConfirmedCause {
  id: string;
  text: string;
  kind: CauseKind | null;
  rootCauseItemId: string | null;
}

/** มาตรการ (FlowAction) */
export interface FlowAction {
  id: string;
  title: string;
  details: string | null;
  ownerId: string;
  dueDate: string | null;
  causeIds: string[];
}

/** ตัวชี้วัดที่ส่งไปบันทึก (EffectivenessMeasure) */
export interface MeasureInput {
  id: string;
  metric: string;
  before: number;
  after: number;
  lowerIsBetter: boolean;
}

/** ตัวชี้วัดพร้อมผลคำนวณ (MeasureDto) */
export interface Measure extends MeasureInput {
  improved: boolean;
  changePercent: number | null;
}

/** ผลประสิทธิผล (EffectivenessDto) */
export interface Effectiveness {
  measures: Measure[];
  checkedOn: string | null;
  conclusion: string | null;
  effective: boolean;
}

/** สาเหตุในสรุปข้อเสนอ (ProposalCause) */
export interface ProposalCause {
  id: string;
  text: string;
  kind: CauseKind;
}

/** มาตรการในสรุปข้อเสนอ (ProposalAction) */
export interface ProposalAction {
  id: string;
  title: string;
  details: string | null;
  ownerName: string;
  dueDate: string | null;
  causes: string[];
}

/** Action Proposal Summary (ActionProposal) */
export interface ActionProposal {
  problemName: string;
  frequency: number;
  score: number;
  causes: ProposalCause[];
  actions: ProposalAction[];
  lastDueDate: string | null;
}

/** รายละเอียด CAR Flow (FlowDetailResponse) */
export interface FlowDetail {
  id: string;
  code: string;
  title: string;
  level: CarLevel;
  scope: FlowScope;
  technique: Technique;
  alpha: number;
  problems: FlowProblem[];
  columnOrder: string[];
  groups: ProblemGroup[];
  weights: Record<string, number>;
  selection: FlowSelection | null;
  rootCause: RootCauseState | null;
  causes: ConfirmedCause[];
  actions: FlowAction[];
  actionsConfirmed: boolean;
  effectiveness: Effectiveness | null;
  completedStep: number;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  analysis: FlowAnalysis | null;
  proposal: ActionProposal | null;
  canEdit: boolean;
  llmAvailable: boolean;
}

/** แถวในรายการ (FlowListItem) */
export interface FlowListItem {
  id: string;
  code: string;
  title: string;
  level: CarLevel;
  scopeLabel: string;
  product?: string | null;
  completedStep: number;
  updatedAt: string;
  version: number;
  canEdit: boolean;
}

/** คำขอขั้นที่ 1 (ScopeBody) */
export interface ScopeInput {
  title: string;
  level: CarLevel;
  mode: ScopeMode;
  projectCodes: string[];
  from: string | null;
  to: string | null;
  technique: Technique;
}

/** ค่า alpha ที่อนุญาต */
export const ALPHAS = [0.01, 0.05, 0.1] as const;

/** ชื่อขั้นทั้ง 8 ของ CAR Workflow */
export const FLOW_STEPS = [
  'ขั้นตอนที่ 0 : วิเคราะห์สาเหตุที่แท้จริงของปัญหา (Initial CAR)',
  'ขั้นตอนที่ 1.1 : รวบรวมปัญหา (List Problems)',
  'ขั้นตอนที่ 1.2 : จัดกลุ่มปัญหา (Categorize Problems)',
  'ขั้นตอนที่ 1.3 : คำนวณและวิเคราะห์ (Calculate and Analyze Problems)',
  'ขั้นตอนที่ 1.4 : เลือกปัญหาที่จะแก้ (Select Problems)',
  'ขั้นตอนที่ 2 : วิเคราะห์สาเหตุของปัญหาและนำเสนอวิธีแก้ (Analyze Root Cause & Propose Action Proposals)',
  'มาตรการแก้ไข',
  'ตรวจประสิทธิผล',
] as const;

/**
 * แปลง completedStep จาก backend (0–9) เป็นความคืบหน้าฝั่ง UI (0–8 หลังนำขั้นยืนยันสาเหตุออก).
 */
export function toUiCompletedStep(backendCompletedStep: number): number {
  if (backendCompletedStep <= 6) return Math.max(0, backendCompletedStep);
  if (backendCompletedStep === 7) return 6;
  return Math.min(8, backendCompletedStep - 1);
}

/**
 * จัดรูปแบบรหัส CAR ให้ใช้ prefix "CAR-" เสมอ (แปลงรหัส FLOW- เดิมเป็น CAR- สำหรับการแสดงผล).
 */
export function formatCarCode(code: string): string {
  return code.replace(/^FLOW-/i, 'CAR-');
}

/**
 * ตัดคำว่า "โครงการ" ออกจากข้อความขอบเขต เพื่อแสดงเฉพาะรหัสโครงการในคอลัมน์ Project Code.
 */
export function formatProjectCodesLabel(scopeLabel: string): string {
  const cleaned = scopeLabel.replace(/^โครงการ\s*/u, '').trim();
  return cleaned || '—';
}

/** ป้ายกิ่ง 6M */
export const FISHBONE_LABEL: Record<FishboneCategory, string> = {
  MAN: 'คน (Man)',
  MACHINE: 'เครื่องมือ/ระบบ (Machine)',
  METHOD: 'วิธีการ/กระบวนการ (Method)',
  MATERIAL: 'ข้อมูล/วัตถุดิบ (Material)',
  MEASUREMENT: 'การวัด (Measurement)',
  ENVIRONMENT: 'สภาพแวดล้อม (Environment)',
};

/** ป้ายวิธีวิเคราะห์ */
export const METHOD_LABEL: Record<RootCauseMethod, string> = {
  FISHBONE: 'Fishbone (6M)',
  FIVE_WHYS: '5 Whys',
  FMEA: 'FMEA',
};

/** ป้ายที่มาของรายการ */
export const SOURCE_LABEL: Record<ItemSource, string> = {
  SYSTEM_RULE: 'ระบบ (กฎ)',
  SYSTEM_LLM: 'ระบบ (LLM)',
  USER_EDITED: 'ผู้ใช้แก้ไข',
  USER_ADDED: 'ผู้ใช้เพิ่ม',
};

/** ป้ายประเภทสาเหตุ */
export const KIND_LABEL: Record<CauseKind, string> = {
  OCCURRENCE: 'สาเหตุที่ทำให้เกิด (Occurrence)',
  ESCAPE: 'สาเหตุที่หลุดรอด/ตรวจไม่พบ (Escape/Detection)',
};

/** ป้ายเทคนิค */
export const TECHNIQUE_LABEL: Record<Technique, string> = {
  PARETO: 'Pareto (80/20)',
  HYPOTHESIS: 'Hypothesis (Chi-square goodness-of-fit)',
};
