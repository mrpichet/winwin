import type {
  FishboneCategory,
  FlowDetail,
  RootCauseItem,
} from '../../../../api/flowTypes';
import { loadSelectedTechniques } from '../../analysisTechniques';
import {
  loadFmeaScores,
  saveFmeaScores,
  type FmeaScoresMap,
} from '../step4/step4Storage';
import { emitWorkspaceChanged } from '../../workspaceSyncBus';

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
}

export interface FmeaTableRow {
  id: string;
  groupId?: string;
  processStep: string;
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
  meetingDate: string;
  attendeesCount: string;
  durationMinutes: string;
  members: CarTeamMemberRow[];
}

export const FISHBONE_BRANCH_ORDER: readonly { category: FishboneCategory; defaultLabel: string; side: 'top' | 'bottom' }[] = [
  { category: 'MAN', defaultLabel: 'คน (Man)', side: 'top' },
  { category: 'MACHINE', defaultLabel: 'เครื่องมือ/ระบบ (Machine)', side: 'top' },
  { category: 'MATERIAL', defaultLabel: 'วัตถุดิบ/ข้อมูล (Material)', side: 'top' },
  { category: 'METHOD', defaultLabel: 'วิธีการ (Method)', side: 'bottom' },
  { category: 'MEASUREMENT', defaultLabel: 'การวัด (Measurement)', side: 'bottom' },
  { category: 'ENVIRONMENT', defaultLabel: 'สภาพแวดล้อม (Environment)', side: 'bottom' },
] as const;

const FISHBONE_KEY = 'car-flow:step6:fishbone-v2:';
const FIVE_WHYS_KEY = 'car-flow:step6:five-whys-v2:';
const FMEA_KEY = 'car-flow:step6:fmea-v2:';
const FISHBONE_DETAILS_KEY = 'car-flow:step6:fishbone-details:';
const FIVE_WHYS_DETAILS_KEY = 'car-flow:step6:five-whys-details:';
const CAR_INFO_KEY = 'car-flow:step6:car-info:';

/**
 * รายการหมวดปัญหาที่เลือกจากขั้นที่ 5 (fallback เป็นกลุ่มทั้งหมดหากยังไม่เลือก).
 */
export function getSelectedProblemCategories(flow: FlowDetail): { groupId: string; name: string }[] {
  const selectedIds = flow.selection?.groupIds?.length
    ? flow.selection.groupIds
    : flow.selection?.groupId
      ? [flow.selection.groupId]
      : [];

  const resolved = selectedIds
    .map((id) => {
      const group = flow.groups.find((g) => g.id === id);
      return group ? { groupId: group.id, name: group.name } : { groupId: id, name: id };
    });

  if (resolved.length > 0) return resolved;
  if (flow.groups.length > 0) {
    return flow.groups.map((g) => ({ groupId: g.id, name: g.name }));
  }
  return [{ groupId: 'default', name: flow.title || 'ปัญหาหลัก' }];
}

export function createFishboneDiagramFromItems(
  groupId: string,
  categoryName: string,
  items: readonly RootCauseItem[],
): FishboneDiagramState {
  const byCategory = new Map<FishboneCategory, FishboneSubCause[]>();
  items.forEach((it, idx) => {
    const cat: FishboneCategory = it.category ?? 'METHOD';
    const text = (it.cause ?? '').trim();
    if (!text) return;
    const list = byCategory.get(cat) ?? [];
    list.push({
      id: `${groupId}-${cat}-${String(idx + 1)}`,
      text,
      highlighted: idx === 0,
    });
    byCategory.set(cat, list);
  });

  return {
    groupId,
    categoryName,
    effectText: categoryName,
    branches: FISHBONE_BRANCH_ORDER.map(({ category, defaultLabel, side }) => ({
      id: `${groupId}-branch-${category}`,
      side,
      category,
      label: defaultLabel,
      causes: byCategory.get(category) ?? [],
    })),
  };
}

export function loadFishboneDiagrams(flow: FlowDetail, fallbackItems: readonly RootCauseItem[]): FishboneByGroup {
  const categories = getSelectedProblemCategories(flow);
  let stored: FishboneByGroup = {};
  try {
    const raw = window.localStorage.getItem(`${FISHBONE_KEY}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        stored = parsed as FishboneByGroup;
      }
    }
  } catch {
    stored = {};
  }

  const out: FishboneByGroup = {};
  for (const cat of categories) {
    const existing = stored[cat.groupId];
    if (existing) {
      out[cat.groupId] = {
        ...existing,
        branches: existing.branches.map((b, idx) => {
          const rawSide: unknown = (b as { side?: unknown }).side;
          const side: 'top' | 'bottom' =
            rawSide === 'top' || rawSide === 'bottom'
              ? rawSide
              : FISHBONE_BRANCH_ORDER.find((def) => def.category === b.category)?.side ?? (idx % 2 === 0 ? 'top' : 'bottom');
          return {
            ...b,
            id: b.id || `${cat.groupId}-branch-${b.category}-${String(idx)}`,
            side,
          };
        }),
      };
    } else {
      out[cat.groupId] = createFishboneDiagramFromItems(cat.groupId, cat.name, fallbackItems);
    }
  }
  return out;
}

export function saveFishboneDiagrams(flowId: string, diagrams: FishboneByGroup): void {
  try {
    window.localStorage.setItem(`${FISHBONE_KEY}${flowId}`, JSON.stringify(diagrams));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

export function fishboneDiagramsToRootCauseItems(diagrams: FishboneByGroup): RootCauseItem[] {
  const out: RootCauseItem[] = [];
  for (const diagram of Object.values(diagrams)) {
    for (const branch of diagram.branches) {
      for (const sub of branch.causes) {
        if (!sub.text.trim()) continue;
        out.push({
          id: sub.id,
          source: 'USER_EDITED',
          category: branch.category,
          cause: `[${diagram.categoryName}] ${sub.text.trim()}`,
          level: null,
          question: null,
          answer: null,
          failureMode: null,
          effect: null,
          severity: null,
          occurrence: null,
          detection: null,
          rpn: null,
        });
      }
    }
  }
  return out;
}

export function createFiveWhysFromItems(flow: FlowDetail, items: readonly RootCauseItem[]): FiveWhysState {
  const categories = getSelectedProblemCategories(flow);
  const problemStatement = categories.map((c) => c.name).join(' / ') || flow.title;
  const steps: FiveWhysStepItem[] =
    items.length > 0
      ? items.map((it, idx) => ({
          id: it.id || `why-${String(idx + 1)}`,
          question: it.question ?? `ทำไมถึงเกิดเหตุการณ์ในขั้นที่ ${String(idx + 1)}?`,
          answer: it.answer ?? '',
        }))
      : Array.from({ length: 5 }, (_, idx) => ({
          id: `why-${String(idx + 1)}`,
          question: `ทำไม? (ขั้นที่ ${String(idx + 1)})`,
          answer: '',
        }));
  return { problemStatement, steps };
}

export function loadFiveWhysState(flow: FlowDetail, fallbackItems: readonly RootCauseItem[]): FiveWhysState {
  try {
    const raw = window.localStorage.getItem(`${FIVE_WHYS_KEY}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        if (typeof rec.problemStatement === 'string' && Array.isArray(rec.steps)) {
          return {
            problemStatement: rec.problemStatement,
            steps: rec.steps as FiveWhysStepItem[],
          };
        }
      }
    }
  } catch {
    // Fall back to default
  }
  return createFiveWhysFromItems(flow, fallbackItems);
}

export function saveFiveWhysState(flowId: string, state: FiveWhysState): void {
  try {
    window.localStorage.setItem(`${FIVE_WHYS_KEY}${flowId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

export function fiveWhysToRootCauseItems(state: FiveWhysState): RootCauseItem[] {
  return state.steps
    .filter((s) => s.answer.trim().length > 0)
    .map((s, idx) => ({
      id: s.id,
      source: 'USER_EDITED',
      category: null,
      cause: null,
      level: idx + 1,
      question: s.question.trim() || `Why ${String(idx + 1)}?`,
      answer: s.answer.trim(),
      failureMode: null,
      effect: null,
      severity: null,
      occurrence: null,
      detection: null,
      rpn: null,
    }));
}

export function resolveRowGroupId(flow: FlowDetail, row: Pick<FmeaTableRow, 'groupId' | 'processStep'>): string | undefined {
  if (row.groupId && flow.groups.some((g) => g.id === row.groupId)) {
    return row.groupId;
  }
  const normalized = row.processStep.trim().toLowerCase();
  if (!normalized) return undefined;
  return flow.groups.find((g) => g.name.trim().toLowerCase() === normalized)?.id;
}

export function isFmeaSelectedInStep4(flowId: string): boolean {
  return loadSelectedTechniques(flowId).includes('FMEA');
}

export function applyStep4ScoresToFmeaRows(
  flow: FlowDetail,
  rows: readonly FmeaTableRow[],
  step4Scores: FmeaScoresMap,
): { rows: FmeaTableRow[]; synced: boolean } {
  let synced = false;
  const updated = rows.map((row) => {
    const groupId = resolveRowGroupId(flow, row);
    const entry = groupId ? step4Scores[groupId] : undefined;
    if (!entry) return groupId ? { ...row, groupId } : row;
    const hasAny = entry.severity !== null || entry.occurrence !== null || entry.detection !== null;
    if (hasAny) synced = true;
    return {
      ...row,
      groupId,
      severity: entry.severity ?? row.severity,
      occurrence: entry.occurrence ?? row.occurrence,
      detection: entry.detection ?? row.detection,
    };
  });
  return { rows: updated, synced };
}

export function syncFmeaRowsToStep4(flow: FlowDetail, rows: readonly FmeaTableRow[]): void {
  if (!isFmeaSelectedInStep4(flow.id)) return;
  const current = loadFmeaScores(flow.id);
  const next: FmeaScoresMap = { ...current };
  let changed = false;
  for (const row of rows) {
    const groupId = resolveRowGroupId(flow, row);
    if (!groupId) continue;
    const prev = next[groupId];
    if (
      !prev ||
      prev.severity !== row.severity ||
      prev.occurrence !== row.occurrence ||
      prev.detection !== row.detection
    ) {
      next[groupId] = {
        severity: row.severity,
        occurrence: row.occurrence,
        detection: row.detection,
      };
      changed = true;
    }
  }
  if (changed) {
    saveFmeaScores(flow.id, next);
  }
}

export function createFmeaRowsFromItems(flow: FlowDetail, items: readonly RootCauseItem[]): FmeaTableRow[] {
  const categories = getSelectedProblemCategories(flow);
  const defaultProcess = categories[0]?.name ?? flow.title;
  const rawRows: FmeaTableRow[] = items.map((it, idx) => {
    const apNum = String(idx + 1).padStart(2, '0');
    const matchedCat = categories[idx % Math.max(1, categories.length)];
    return {
      id: it.id || `fmea-${String(idx + 1)}`,
      groupId: matchedCat?.groupId,
      processStep: matchedCat?.name ?? defaultProcess,
      failureMode: it.failureMode ?? '',
      effect: it.effect ?? '',
      severity: it.severity ?? 5,
      cause: it.cause ?? '',
      occurrence: it.occurrence ?? 5,
      detection: it.detection ?? 5,
      actionProposals: [`AP#${apNum}`],
    };
  });

  if (isFmeaSelectedInStep4(flow.id)) {
    return applyStep4ScoresToFmeaRows(flow, rawRows, loadFmeaScores(flow.id)).rows;
  }
  return rawRows;
}

export function loadFmeaRows(flow: FlowDetail, fallbackItems: readonly RootCauseItem[]): FmeaTableRow[] {
  let baseRows: FmeaTableRow[] | null = null;
  try {
    const raw = window.localStorage.getItem(`${FMEA_KEY}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        baseRows = parsed as FmeaTableRow[];
      }
    }
  } catch {
    baseRows = null;
  }

  const step4Active = isFmeaSelectedInStep4(flow.id);
  const step4Scores = step4Active ? loadFmeaScores(flow.id) : {};

  if (!baseRows) {
    baseRows = createFmeaRowsFromItems(flow, fallbackItems);
    // หากยังไม่มีแถว FMEA แต่ขั้นที่ 4 มีการประเมิน FMEA ไว้แล้ว ให้สร้างแถวตั้งต้นจากหมวดที่เลือกในขั้นที่ 5
    if (baseRows.length === 0 && step4Active && Object.keys(step4Scores).length > 0) {
      const categories = getSelectedProblemCategories(flow);
      baseRows = categories
        .filter((cat) => Boolean(step4Scores[cat.groupId]))
        .map((cat, idx) => {
          const entry = step4Scores[cat.groupId];
          return {
            id: `fmea-sync-${cat.groupId}`,
            groupId: cat.groupId,
            processStep: cat.name,
            failureMode: '',
            effect: '',
            severity: entry?.severity ?? 5,
            cause: '',
            occurrence: entry?.occurrence ?? 5,
            detection: entry?.detection ?? 5,
            actionProposals: [`AP#${String(idx + 1).padStart(2, '0')}`],
          };
        });
    }
  }

  if (step4Active && Object.keys(step4Scores).length > 0) {
    return applyStep4ScoresToFmeaRows(flow, baseRows, step4Scores).rows;
  }
  return baseRows;
}

export function saveFmeaRows(flowId: string, rows: readonly FmeaTableRow[]): void {
  try {
    window.localStorage.setItem(`${FMEA_KEY}${flowId}`, JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

export function fmeaRowsToRootCauseItems(rows: readonly FmeaTableRow[]): RootCauseItem[] {
  return rows.map((row) => ({
    id: row.id,
    source: 'USER_EDITED',
    category: null,
    cause: row.cause.trim(),
    level: null,
    question: null,
    answer: null,
    failureMode: row.failureMode.trim(),
    effect: row.effect.trim(),
    severity: row.severity,
    occurrence: row.occurrence,
    detection: row.detection,
    rpn: row.severity * row.occurrence * row.detection,
  }));
}

function defaultActionLevel(flow: FlowDetail): SummaryActionLevel {
  return flow.level === 'ORGANIZATION' ? 'Organization' : 'Project';
}

export function buildInitialFishboneDetails(
  flow: FlowDetail,
  diagrams: FishboneByGroup,
): CarSummaryDetailRow[] {
  const level = defaultActionLevel(flow);
  const rows: CarSummaryDetailRow[] = [];

  for (const diagram of Object.values(diagrams)) {
    for (const branch of diagram.branches) {
      for (const sub of branch.causes) {
        if (sub.highlighted && sub.text.trim()) {
          rows.push({
            id: `fb-det-${sub.id}`,
            topic: diagram.effectText || diagram.categoryName,
            category: branch.label,
            rootCause: sub.text.trim(),
            solution: '',
            actionLevel: level,
            actionStatus: 'Open',
            actionDate: '',
            owner: '',
          });
        }
      }
    }
  }

  if (rows.length === 0) {
    const categories = getSelectedProblemCategories(flow);
    return categories.map((cat, idx) => ({
      id: `fb-det-init-${cat.groupId}-${String(idx + 1)}`,
      topic: cat.name,
      category: '',
      rootCause: '',
      solution: '',
      actionLevel: level,
      actionStatus: 'Open',
      actionDate: '',
      owner: '',
    }));
  }
  return rows;
}

export function buildInitialFiveWhysDetails(
  flow: FlowDetail,
  fiveWhys: FiveWhysState,
): CarSummaryDetailRow[] {
  const nonEmptySteps = fiveWhys.steps.filter((s) => s.answer.trim().length > 0);
  const lastAnswer = nonEmptySteps.at(-1)?.answer.trim() ?? '';
  return [
    {
      id: `fw-det-1`,
      topic: fiveWhys.problemStatement || flow.title,
      category: '5 Whys',
      rootCause: lastAnswer,
      solution: '',
      actionLevel: defaultActionLevel(flow),
      actionStatus: 'Open',
      actionDate: '',
      owner: '',
    },
  ];
}

export function loadFishboneDetails(
  flow: FlowDetail,
  diagrams: FishboneByGroup,
): CarSummaryDetailRow[] {
  try {
    const raw = window.localStorage.getItem(`${FISHBONE_DETAILS_KEY}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as CarSummaryDetailRow[];
    }
  } catch {
    // Fall back to initial
  }
  return buildInitialFishboneDetails(flow, diagrams);
}

export function saveFishboneDetails(flowId: string, rows: readonly CarSummaryDetailRow[]): void {
  try {
    window.localStorage.setItem(`${FISHBONE_DETAILS_KEY}${flowId}`, JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

export function loadFiveWhysDetails(
  flow: FlowDetail,
  fiveWhys: FiveWhysState,
): CarSummaryDetailRow[] {
  try {
    const raw = window.localStorage.getItem(`${FIVE_WHYS_DETAILS_KEY}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as CarSummaryDetailRow[];
    }
  } catch {
    // Fall back to initial
  }
  return buildInitialFiveWhysDetails(flow, fiveWhys);
}

export function saveFiveWhysDetails(flowId: string, rows: readonly CarSummaryDetailRow[]): void {
  try {
    window.localStorage.setItem(`${FIVE_WHYS_DETAILS_KEY}${flowId}`, JSON.stringify(rows));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

export function defaultCarInformation(flow: FlowDetail): CarInformationState {
  const projectDisplay =
    flow.scope.projectCodes.length > 0
      ? flow.scope.projectCodes.join(', ')
      : flow.scope.mode === 'DATE_RANGE'
        ? `ช่วงวันที่ ${flow.scope.from ?? ''} ถึง ${flow.scope.to ?? ''}`
        : '';
  return {
    productProjectName: projectDisplay,
    carTopic: '',
    issueId: '',
    meetingDate: '',
    attendeesCount: '',
    durationMinutes: '',
    members: [{ id: 'tm-1', name: '', role: '' }],
  };
}

export function loadCarInformation(flow: FlowDetail): CarInformationState {
  const defaults = defaultCarInformation(flow);
  try {
    const raw = window.localStorage.getItem(`${CAR_INFO_KEY}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        return {
          productProjectName:
            typeof rec.productProjectName === 'string' && rec.productProjectName.trim() !== ''
              ? rec.productProjectName
              : defaults.productProjectName,
          carTopic: typeof rec.carTopic === 'string' ? rec.carTopic : '',
          issueId: typeof rec.issueId === 'string' ? rec.issueId : '',
          meetingDate: typeof rec.meetingDate === 'string' ? rec.meetingDate : '',
          attendeesCount: typeof rec.attendeesCount === 'string' ? rec.attendeesCount : '',
          durationMinutes: typeof rec.durationMinutes === 'string' ? rec.durationMinutes : '',
          members: Array.isArray(rec.members)
            ? (rec.members as CarTeamMemberRow[])
            : defaults.members,
        };
      }
    }
  } catch {
    // Fall back to defaults
  }
  return defaults;
}

export function saveCarInformation(flowId: string, state: CarInformationState): void {
  try {
    window.localStorage.setItem(`${CAR_INFO_KEY}${flowId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

/**
 * คำนวณ CAR Effort (Man-days) = (จำนวนผู้เข้าประชุม × ระยะเวลา(นาที)) / (60 × 8) ปัดทศนิยมสูงสุด 3 ตำแหน่ง.
 */
export function calculateCarEffortManDays(attendeesCount: string, durationMinutes: string): string {
  const people = Number(attendeesCount);
  const mins = Number(durationMinutes);
  if (!attendeesCount.trim() || !durationMinutes.trim() || !Number.isFinite(people) || !Number.isFinite(mins) || people <= 0 || mins <= 0) {
    return '—';
  }
  const manDays = (people * mins) / 480;
  return Number(manDays.toFixed(3)).toString();
}
