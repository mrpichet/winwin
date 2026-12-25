import type { FishboneCategory } from '../../../../api/flowTypes';

export interface FishboneSubCause {
  id: string;
  text: string;
  highlighted: boolean;
}

export interface FishboneBranch {
  id: string;
  side: 'top' | 'bottom';
  category: FishboneCategory;
  label: string;
  causes: FishboneSubCause[];
}

export interface FishboneDiagramState {
  groupId: string;
  categoryName: string;
  effectText: string;
  branches: FishboneBranch[];
}

export type FishboneByGroup = Record<string, FishboneDiagramState>;

export interface FiveWhysStepItem {
  id: string;
  question: string;
  answer: string;
}

export interface FiveWhysState {
  problemStatement: string;
  steps: FiveWhysStepItem[];
  /** แยกแผนภาพ 5 Whys รายหมวดปัญหาตาม groupId ที่เลือกจากขั้นที่ 5 */
  byGroup?: Record<string, { problemStatement: string; steps: FiveWhysStepItem[] }>;
}

export interface FmeaTableRow {
  id: string;
  groupId?: string;
  processStep: string;
  processActivity?: string;
  failureMode: string;
  effect: string;
  severity: number;
  cause: string;
  occurrence: number;
  detection: number;
  actionProposals: string[];
  recalcSeverity?: number | null;
  recalcOccurrence?: number | null;
  recalcDetection?: number | null;
}

export type SummaryActionLevel = 'Organization' | 'Project' | 'Product & Service';
export type SummaryActionStatus = 'Open' | 'In Progress' | 'Closed';

export interface CarSummaryDetailRow {
  id: string;
  topic: string;
  category: string;
  rootCause: string;
  solution: string;
  actionLevel: SummaryActionLevel;
  actionProposals?: string[];
  actionStatus: SummaryActionStatus;
  actionDate: string;
  owner: string;
}

export interface CarTeamMemberRow {
  id: string;
  name: string;
  role: string;
}

export interface CarInformationState {
  productProjectName: string;
  carTopic: string;
  issueId: string;
  approvedBy?: string;
  approvedDate?: string;
  meetingDate: string;
  attendeesCount: string;
  durationMinutes: string;
  members: CarTeamMemberRow[];
}

export const FISHBONE_BRANCH_ORDER: readonly {
  category: FishboneCategory;
  defaultLabel: string;
  side: 'top' | 'bottom';
}[] = [
  { category: 'MAN', defaultLabel: 'คน (Man)', side: 'top' },
  { category: 'MACHINE', defaultLabel: 'เครื่องมือ/ระบบ (Machine)', side: 'top' },
  { category: 'MATERIAL', defaultLabel: 'วัตถุดิบ/ข้อมูล (Material)', side: 'top' },
  { category: 'METHOD', defaultLabel: 'วิธีการ (Method)', side: 'bottom' },
  { category: 'MEASUREMENT', defaultLabel: 'การวัด (Measurement)', side: 'bottom' },
  { category: 'ENVIRONMENT', defaultLabel: 'สภาพแวดล้อม (Environment)', side: 'bottom' },
] as const;
