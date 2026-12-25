import { strToU8, zipSync } from 'fflate';
import {
  formatCarCode,
  METHOD_LABEL,
  type FlowDetail,
  type FlowProblem,
  type RootCauseMethod,
} from '../../api/flowTypes';
import { readStorageJson } from '../../lib/storage';
import type { ActionProposalInfoRecord } from './ActionProposalDetailPage';
import { ANALYSIS_TECHNIQUES, loadSelectedTechniques, type AnalysisTechnique } from './analysisTechniques';
import { FLOW_CATEGORIES, resolveFlowCategory } from './flowCategories';
import { FLOW_STORAGE_KEYS } from './flowConstants';
import { loadStep1Metadata, PROBLEM_TYPE_LABEL } from './step1Metadata';
import {
  loadFmeaScores,
  loadPickAssignments,
  loadPrimaryTechnique,
  type PickQuadrant,
} from './steps/step4/step4Storage';
import {
  calculateCarEffortManDays,
  loadCarInformation,
  loadFishboneDetails,
  loadFishboneDiagrams,
  loadFiveWhysDetails,
  loadFiveWhysState,
  loadFmeaRows,
  type CarSummaryDetailRow,
  type FishboneByGroup,
  type FiveWhysState,
  type FmeaTableRow,
} from './steps/step6/step6Storage';

const MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
type CellValue = string | number | boolean;

interface WorkbookSheet {
  name: string;
  rows: CellValue[][];
  headerRow: number;
}

export interface FlowWorkbook {
  sheets: WorkbookSheet[];
}

const TECHNIQUE_LABEL_MAP = new Map<AnalysisTechnique, string>(
  ANALYSIS_TECHNIQUES.map((t) => [t.id, t.label]),
);

const PICK_QUADRANT_LABEL: Record<PickQuadrant, string> = {
  IMPLEMENT: 'Implement (ทำทันที)',
  CHALLENGE: 'Challenge (ท้าทาย)',
  POSSIBLE: 'Possible (เป็นไปได้)',
  KILL: 'Kill (ไม่คุ้มทำ)',
};

const VALID_STEP6_METHODS = new Set<string>(['FISHBONE', 'FIVE_WHYS', 'FMEA']);
const STEP6_METHOD_ORDER: readonly RootCauseMethod[] = ['FISHBONE', 'FIVE_WHYS', 'FMEA'];

function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim() || 'Sheet';
  let candidate = cleaned.slice(0, 31).trim();
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = ` (${String(suffix)})`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length)).trim()}${tag}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function addIdentity(sheet: WorkbookSheet, flow: FlowDetail, stage: string): void {
  sheet.rows.push(['CAR ID', formatCarCode(flow.code)]);
  sheet.rows.push(['CAR Name', flow.title]);
  sheet.rows.push(['Stage', stage]);
  sheet.rows.push([]);
}

function addTableHeader(sheet: WorkbookSheet, values: string[], setFilterHeader = true): void {
  sheet.rows.push(values);
  if (setFilterHeader && sheet.headerRow === 0) {
    sheet.headerRow = sheet.rows.length;
  }
}

function val(input: string | number | boolean | null | undefined): CellValue {
  return input ?? '';
}

function problemValues(problem: FlowProblem): CellValue[] {
  return [
    problem.id,
    problem.name,
    problem.category,
    problem.description ?? '',
    problem.frequency,
    String(problem.weight),
    problem.metricValue === null || problem.metricValue === undefined ? '' : String(problem.metricValue),
    problem.projectId ?? problem.projectCode,
  ];
}

function formatTechniqueList(techniques: readonly AnalysisTechnique[]): string {
  return techniques.map((t) => TECHNIQUE_LABEL_MAP.get(t) ?? t).join(', ');
}

function addStep1ScopeSheet(sheets: WorkbookSheet[], flow: FlowDetail, usedNames: Set<string>): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 1 Scope & Setup', usedNames),
    rows: [],
    headerRow: 0,
  };
  const step1 = loadStep1Metadata(flow.id, flow.level, flow.scope.projectCodes);
  const category = resolveFlowCategory(flow);
  const categoryLabel = FLOW_CATEGORIES[category].title;
  const selectedTechniques = loadSelectedTechniques(flow.id);
  const projects = step1.selectedProjects.length > 0 ? step1.selectedProjects : flow.scope.projectCodes;
  const periodFrom = step1.periodFrom || flow.scope.from || '';
  const periodTo = step1.periodTo || flow.scope.to || '';

  addIdentity(sheet, flow, 'Step 1: Scope & Setup');
  sheet.rows.push(['CAR Level', flow.level]);
  sheet.rows.push(['CAR Database Category', categoryLabel]);
  sheet.rows.push(['Problem Type', PROBLEM_TYPE_LABEL[step1.problemType]]);
  sheet.rows.push(['Scope Mode', flow.scope.mode]);
  sheet.rows.push(['Projects', projects.join(', ')]);
  sheet.rows.push(['Product', val(step1.product)]);
  sheet.rows.push(['Process', val(step1.process)]);
  sheet.rows.push(['Period From', periodFrom]);
  sheet.rows.push(['Period To', periodTo]);
  sheet.rows.push(['Selected Analysis Techniques', formatTechniqueList(selectedTechniques)]);

  if (step1.problemType === 'SINGLE_PROBLEM') {
    sheet.rows.push([]);
    sheet.rows.push(['Single Problem Name', val(step1.singleProblemName)]);
    sheet.rows.push(['Single Problem Category', val(step1.singleProblemCategory)]);
    sheet.rows.push(['Single Problem Description', val(step1.singleProblemDescription)]);
    sheet.rows.push(['Single Problem Frequency', val(step1.singleProblemFrequency)]);
  }

  sheet.rows.push([]);
  sheet.rows.push(['Created At', flow.createdAt]);
  sheet.rows.push(['Updated At', flow.updatedAt]);
  sheets.push(sheet);
}

function addStep2ProblemSheet(sheets: WorkbookSheet[], flow: FlowDetail, usedNames: Set<string>): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 2 Problem Table', usedNames),
    rows: [],
    headerRow: 0,
  };
  addIdentity(sheet, flow, 'Step 2: Problem Table');
  addTableHeader(sheet, ['ID', 'Problem Name', 'Category', 'Description', 'Frequency', 'Weight', 'Metric Value', 'Project ID']);
  flow.problems.forEach((problem) => sheet.rows.push(problemValues(problem)));
  sheets.push(sheet);
}

function addStep3GroupingSheet(sheets: WorkbookSheet[], flow: FlowDetail, usedNames: Set<string>): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 3 Problem Grouping', usedNames),
    rows: [],
    headerRow: 0,
  };
  const problemById = new Map(flow.problems.map((p) => [p.id, p]));
  addIdentity(sheet, flow, 'Step 3: Problem Grouping');
  addTableHeader(sheet, [
    'Group No.',
    'Group ID',
    'Group Name',
    'Origin',
    'Problem Count',
    'Problem IDs',
    'Problem Names',
  ]);
  flow.groups.forEach((group, idx) => {
    const names = group.problemIds
      .map((pid) => problemById.get(pid)?.name ?? pid)
      .join('; ');
    sheet.rows.push([
      idx + 1,
      group.id,
      group.name,
      group.origin,
      group.problemIds.length,
      group.problemIds.join(', '),
      names,
    ]);
  });
  sheets.push(sheet);
}

function addStep4CalculationSheet(sheets: WorkbookSheet[], flow: FlowDetail, usedNames: Set<string>): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 4 Calculation & Analysis', usedNames),
    rows: [],
    headerRow: 0,
  };
  const analysis = flow.analysis;
  const selectedTechniques = loadSelectedTechniques(flow.id);
  const primaryTechnique = loadPrimaryTechnique(flow.id);
  const fmeaScores = loadFmeaScores(flow.id);
  const pickAssignments = loadPickAssignments(flow.id);

  addIdentity(sheet, flow, 'Step 4: Calculation and Analysis');
  sheet.rows.push(['Selected Techniques', formatTechniqueList(selectedTechniques)]);
  sheet.rows.push([
    'Primary Technique',
    primaryTechnique ? (TECHNIQUE_LABEL_MAP.get(primaryTechnique) ?? primaryTechnique) : val(analysis?.technique ?? flow.technique),
  ]);
  sheet.rows.push(['Alpha', val(analysis?.chiSquare?.alpha ?? flow.alpha)]);
  sheet.rows.push(['Recommended Group ID', val(analysis?.recommendedGroupId)]);
  sheet.rows.push(['Recommendation', val(analysis?.recommendationReason)]);
  sheet.rows.push(['Pareto Total Score', val(analysis?.pareto?.totalScore)]);
  sheet.rows.push(['Pareto Threshold', val(analysis?.pareto?.threshold)]);
  sheet.rows.push(['Pareto Message', val(analysis?.pareto?.message)]);
  sheet.rows.push(['Chi-square', val(analysis?.chiSquare?.chiSquare)]);
  sheet.rows.push(['Degrees of Freedom', val(analysis?.chiSquare?.degreesOfFreedom)]);
  sheet.rows.push(['P-value', val(analysis?.chiSquare?.pValue)]);
  sheet.rows.push(['Reject H0', val(analysis?.chiSquare?.rejectH0)]);
  sheet.rows.push(['Testable', val(analysis?.chiSquare?.testable)]);
  sheet.rows.push(['Chi-square Conclusion', val(analysis?.chiSquare?.conclusion)]);
  sheet.rows.push(['Warnings', val(analysis?.chiSquare?.warnings.join('; '))]);
  sheet.rows.push([]);
  addTableHeader(sheet, [
    'Group ID',
    'Group Name',
    'Problem IDs',
    'Frequency',
    'Weight',
    'Score',
    'Pareto Percent',
    'Cumulative Percent',
    'Vital Few',
    'Observed',
    'Expected',
    'Residual',
    'Significant',
  ]);

  const groups = new Map(flow.groups.map((group) => [group.id, group]));
  const scores = new Map((analysis?.scores ?? []).map((score) => [score.groupId, score]));
  const pareto = new Map((analysis?.pareto?.points ?? []).map((point) => [point.groupId, point]));
  const chiSquare = new Map((analysis?.chiSquare?.rows ?? []).map((row) => [row.groupId, row]));
  const groupIds = [...new Set([...groups.keys(), ...scores.keys(), ...pareto.keys(), ...chiSquare.keys()])];

  groupIds.forEach((groupId) => {
    const group = groups.get(groupId);
    const score = scores.get(groupId);
    const paretoPoint = pareto.get(groupId);
    const chiSquareRow = chiSquare.get(groupId);
    sheet.rows.push([
      groupId,
      score?.name ?? group?.name ?? '',
      group?.problemIds.join(', ') ?? '',
      val(score?.frequency),
      val(score?.weight ?? flow.weights[groupId]),
      val(score?.score),
      val(paretoPoint?.percent),
      val(paretoPoint?.cumulativePercent),
      val(paretoPoint?.vitalFew),
      val(chiSquareRow?.observed),
      val(chiSquareRow?.expected),
      val(chiSquareRow?.residual),
      val(chiSquareRow?.significant),
    ]);
  });

  // รวมผล FMEA (Step 4) ไว้ในชีตขั้นที่ 4 ด้วยหากเลือก FMEA หรือมีข้อมูลคะแนน
  if (selectedTechniques.includes('FMEA') || Object.keys(fmeaScores).length > 0) {
    sheet.rows.push([]);
    sheet.rows.push(['FMEA (Step 4)']);
    addTableHeader(
      sheet,
      ['Group ID', 'Group Name', 'Frequency', 'Severity (S)', 'Occurrence (O)', 'Escaping Detection (E)', 'RPN (S x O x E)'],
      false,
    );
    groupIds.forEach((groupId) => {
      const group = groups.get(groupId);
      const score = scores.get(groupId);
      const entry = fmeaScores[groupId];
      const s = entry?.severity ?? null;
      const o = entry?.occurrence ?? null;
      const d = entry?.detection ?? null;
      const rpn = s !== null && o !== null && d !== null ? s * o * d : '';
      sheet.rows.push([
        groupId,
        score?.name ?? group?.name ?? '',
        val(score?.frequency),
        val(s),
        val(o),
        val(d),
        rpn,
      ]);
    });
  }

  // รวมผล Pick Chart (Step 4) ไว้ในชีตขั้นที่ 4 ด้วยหากเลือก Pick Chart หรือมีข้อมูลจัดกลุ่ม
  if (selectedTechniques.includes('PICK_CHART') || Object.keys(pickAssignments).length > 0) {
    sheet.rows.push([]);
    sheet.rows.push(['PICK chart (Step 4)']);
    addTableHeader(sheet, ['Group ID', 'Group Name', 'Quadrant'], false);
    groupIds.forEach((groupId) => {
      const group = groups.get(groupId);
      const score = scores.get(groupId);
      const quadrant = pickAssignments[groupId];
      sheet.rows.push([
        groupId,
        score?.name ?? group?.name ?? '',
        quadrant ? PICK_QUADRANT_LABEL[quadrant] : 'Unassigned',
      ]);
    });
  }

  sheets.push(sheet);
}

function addStep5SelectionSheet(sheets: WorkbookSheet[], flow: FlowDetail, usedNames: Set<string>): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 5 Problem Selection', usedNames),
    rows: [],
    headerRow: 0,
  };
  const selection = flow.selection;
  const primaryTechnique = loadPrimaryTechnique(flow.id);
  const selectedIds = selection?.groupIds?.length
    ? selection.groupIds
    : selection?.groupId
      ? [selection.groupId]
      : [];
  const groups = new Map(flow.groups.map((g) => [g.id, g]));
  const scores = new Map((flow.analysis?.scores ?? []).map((s) => [s.groupId, s]));

  addIdentity(sheet, flow, 'Step 5: Problem Selection');
  sheet.rows.push([
    'Primary Technique',
    primaryTechnique ? (TECHNIQUE_LABEL_MAP.get(primaryTechnique) ?? primaryTechnique) : val(flow.analysis?.technique ?? flow.technique),
  ]);
  sheet.rows.push(['Recommended Group ID', val(selection?.recommendedGroupId ?? flow.analysis?.recommendedGroupId)]);
  sheet.rows.push(['Follows Recommendation', val(selection?.followsResult)]);
  sheet.rows.push(['Reason', val(selection?.reason)]);
  sheet.rows.push([]);
  addTableHeader(sheet, [
    'Priority Rank',
    'Group ID',
    'Group Name',
    'Problem Count',
    'Frequency',
    'Weight',
    'Score',
  ]);

  selectedIds.forEach((groupId, idx) => {
    const group = groups.get(groupId);
    const score = scores.get(groupId);
    sheet.rows.push([
      idx + 1,
      groupId,
      score?.name ?? group?.name ?? groupId,
      group?.problemIds.length ?? '',
      val(score?.frequency),
      val(score?.weight ?? flow.weights[groupId]),
      val(score?.score),
    ]);
  });

  sheets.push(sheet);
}

function loadSelectedStep6Methods(flow: FlowDetail): RootCauseMethod[] {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step6Methods}${flow.id}`);
  if (Array.isArray(parsed)) {
    const valid = parsed.filter(
      (item): item is RootCauseMethod => typeof item === 'string' && VALID_STEP6_METHODS.has(item),
    );
    if (valid.length > 0) {
      return STEP6_METHOD_ORDER.filter((m) => valid.includes(m));
    }
  }
  if (flow.rootCause?.current?.method) {
    return [flow.rootCause.current.method];
  }
  return ['FISHBONE'];
}

function addSummaryDetailSection(sheet: WorkbookSheet, details: readonly CarSummaryDetailRow[]): void {
  sheet.rows.push([]);
  sheet.rows.push(['สรุปข้อมูลวิเคราะห์สาเหตุของปัญหา (CAR)']);
  addTableHeader(
    sheet,
    [
      'No.',
      'Problem/CAR Topic',
      'Category',
      'Root Cause',
      'Solution / Action',
      'Action Level',
      'Action Proposal',
      'Action Status',
      'Action Date',
      'Owner',
    ],
    false,
  );
  details.forEach((row, idx) => {
    sheet.rows.push([
      idx + 1,
      row.topic,
      row.category,
      row.rootCause,
      row.solution,
      row.actionLevel,
      (row.actionProposals ?? []).join(', '),
      row.actionStatus,
      row.actionDate,
      row.owner,
    ]);
  });
}

function addStep6CarInfoSheet(
  sheets: WorkbookSheet[],
  flow: FlowDetail,
  selectedMethods: readonly RootCauseMethod[],
  usedNames: Set<string>,
): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 6 CAR Information', usedNames),
    rows: [],
    headerRow: 0,
  };
  const carInfo = loadCarInformation(flow);
  const effortManDays = calculateCarEffortManDays(carInfo.attendeesCount, carInfo.durationMinutes);

  addIdentity(sheet, flow, 'Step 6: CAR Information & Team Member');
  sheet.rows.push(['Selected Root Cause Methods', selectedMethods.map((m) => METHOD_LABEL[m]).join(', ')]);
  sheet.rows.push(['Product/Project Name', carInfo.productProjectName]);
  sheet.rows.push(['CAR Topic', carInfo.carTopic]);
  sheet.rows.push(['Issue ID', carInfo.issueId]);
  sheet.rows.push(['Approved by', carInfo.approvedBy ?? '']);
  sheet.rows.push(['Approved Date', carInfo.approvedDate ?? '']);
  sheet.rows.push(['CAR Meeting Date', carInfo.meetingDate]);
  sheet.rows.push(['จำนวนผู้เข้าประชุม CAR (คน)', carInfo.attendeesCount]);
  sheet.rows.push(['ระยะเวลาที่ใช้ในการประชุม (นาที)', carInfo.durationMinutes]);
  sheet.rows.push(['รวม CAR Effort (Man-days)', effortManDays]);
  sheet.rows.push([]);
  sheet.rows.push(['CAR Team Member']);
  addTableHeader(sheet, ['No.', 'Name', 'Role'], false);
  carInfo.members.forEach((member, idx) => {
    sheet.rows.push([idx + 1, member.name, member.role]);
  });

  sheets.push(sheet);
}

function addStep6FishboneSheet(
  sheets: WorkbookSheet[],
  flow: FlowDetail,
  diagrams: FishboneByGroup,
  details: readonly CarSummaryDetailRow[],
  usedNames: Set<string>,
): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 6 - Fishbone (6M)', usedNames),
    rows: [],
    headerRow: 0,
  };
  addIdentity(sheet, flow, 'Step 6: Root Cause Analysis — Fishbone (6M)');
  addTableHeader(sheet, ['Category / Effect', '6M Branch', 'Cause', 'Highlighted (Root Cause)']);

  for (const diagram of Object.values(diagrams)) {
    for (const branch of diagram.branches) {
      for (const cause of branch.causes) {
        if (!cause.text.trim()) continue;
        sheet.rows.push([
          diagram.effectText || diagram.categoryName,
          branch.label,
          cause.text.trim(),
          cause.highlighted,
        ]);
      }
    }
  }

  addSummaryDetailSection(sheet, details);
  sheets.push(sheet);
}

function addStep6FiveWhysSheet(
  sheets: WorkbookSheet[],
  flow: FlowDetail,
  fiveWhys: FiveWhysState,
  details: readonly CarSummaryDetailRow[],
  usedNames: Set<string>,
): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 6 - 5 Whys', usedNames),
    rows: [],
    headerRow: 0,
  };
  addIdentity(sheet, flow, 'Step 6: Root Cause Analysis — 5 Whys');
  addTableHeader(sheet, ['Category / Problem Statement', 'Step', 'Question', 'Answer']);

  const entries =
    fiveWhys.byGroup && Object.keys(fiveWhys.byGroup).length > 0
      ? Object.values(fiveWhys.byGroup)
      : [{ problemStatement: fiveWhys.problemStatement, steps: fiveWhys.steps }];

  for (const entry of entries) {
    entry.steps.forEach((step, idx) => {
      sheet.rows.push([
        entry.problemStatement,
        idx + 1,
        step.question,
        step.answer,
      ]);
    });
  }

  addSummaryDetailSection(sheet, details);
  sheets.push(sheet);
}

function addStep6FmeaSheet(
  sheets: WorkbookSheet[],
  flow: FlowDetail,
  fmeaRows: readonly FmeaTableRow[],
  usedNames: Set<string>,
): void {
  const sheet: WorkbookSheet = {
    name: sanitizeSheetName('Step 6 - FMEA', usedNames),
    rows: [],
    headerRow: 0,
  };
  addIdentity(sheet, flow, 'Step 6: Root Cause Analysis — FMEA');
  addTableHeader(sheet, [
    'No.',
    'Process Step',
    'Process Activity',
    'Potential Failure Mode',
    'Effect of Potential Failure',
    'Severity (S)',
    'Root Cause(s)',
    'Occurrence (O)',
    'Escaping Detection (E)',
    'RPN (S x O x E)',
    'Preventive & Mitigation (AP#)',
    'Re-Calc Severity',
    'Re-Calc Occurrence',
    'Re-Calc Detection',
    'Re-Calc RPN (S x O x E)',
  ]);

  fmeaRows.forEach((row, idx) => {
    const s = row.severity >= 1 ? row.severity : '';
    const o = row.occurrence >= 1 ? row.occurrence : '';
    const d = row.detection >= 1 ? row.detection : '';
    const rpn = typeof s === 'number' && typeof o === 'number' && typeof d === 'number' ? s * o * d : '';
    const rs = row.recalcSeverity ?? null;
    const ro = row.recalcOccurrence ?? null;
    const rd = row.recalcDetection ?? null;
    const recalcRpn = rs !== null && ro !== null && rd !== null ? rs * ro * rd : '';
    sheet.rows.push([
      idx + 1,
      row.processStep,
      row.processActivity ?? '',
      row.failureMode,
      row.effect,
      s,
      row.cause,
      o,
      d,
      rpn,
      row.actionProposals.join(', '),
      val(rs),
      val(ro),
      val(rd),
      recalcRpn,
    ]);
  });

  sheets.push(sheet);
}

function loadActionProposalRecord(flowId: string, apId: string): ActionProposalInfoRecord | null {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.actionProposal}${flowId}:${apId}`);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const rec = parsed as Record<string, unknown>;
  return {
    apId,
    actionProposalName: typeof rec.actionProposalName === 'string' ? rec.actionProposalName : '',
    originator: typeof rec.originator === 'string' ? rec.originator : '',
    problem: typeof rec.problem === 'string' ? rec.problem : '',
    problemDescription: typeof rec.problemDescription === 'string' ? rec.problemDescription : '',
    rootCause: typeof rec.rootCause === 'string' ? rec.rootCause : '',
    rootCauseCategory: typeof rec.rootCauseCategory === 'string' ? rec.rootCauseCategory : '',
    phaseOriginated: typeof rec.phaseOriginated === 'string' ? rec.phaseOriginated : '',
    phaseFound: typeof rec.phaseFound === 'string' ? rec.phaseFound : '',
    implementationStrategy: typeof rec.implementationStrategy === 'string' ? rec.implementationStrategy : '',
    stepOfActionProposal: typeof rec.stepOfActionProposal === 'string' ? rec.stepOfActionProposal : '',
    status:
      rec.status === 'In Progress' || rec.status === 'Complete' || rec.status === 'Open'
        ? rec.status
        : 'Open',
  };
}

function listStoredActionProposalIds(flowId: string): string[] {
  if (typeof window === 'undefined') return [];
  const prefix = `${FLOW_STORAGE_KEYS.actionProposal}${flowId}:`;
  const ids: string[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        const apId = key.slice(prefix.length).trim();
        if (apId) ids.push(apId);
      }
    }
  } catch {
    return [];
  }
  return ids;
}

function compareApIds(a: string, b: string): number {
  const numA = Number(/\d+/.exec(a)?.[0] ?? Number.NaN);
  const numB = Number(/\d+/.exec(b)?.[0] ?? Number.NaN);
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.localeCompare(b);
}

function addActionProposalSheets(
  sheets: WorkbookSheet[],
  flow: FlowDetail,
  fishboneDetails: readonly CarSummaryDetailRow[],
  fiveWhysDetails: readonly CarSummaryDetailRow[],
  fmeaRows: readonly FmeaTableRow[],
  usedNames: Set<string>,
): void {
  const sourcesByApId = new Map<string, Set<string>>();
  const register = (apId: string, sourceLabel: string) => {
    const trimmed = apId.trim();
    if (!trimmed) return;
    let set = sourcesByApId.get(trimmed);
    if (!set) {
      set = new Set<string>();
      sourcesByApId.set(trimmed, set);
    }
    if (sourceLabel) set.add(sourceLabel);
  };

  for (const r of fishboneDetails) {
    for (const ap of r.actionProposals ?? []) {
      register(ap, METHOD_LABEL.FISHBONE);
    }
  }
  for (const r of fiveWhysDetails) {
    for (const ap of r.actionProposals ?? []) {
      register(ap, METHOD_LABEL.FIVE_WHYS);
    }
  }
  for (const r of fmeaRows) {
    for (const ap of r.actionProposals) {
      register(ap, METHOD_LABEL.FMEA);
    }
  }
  for (const ap of listStoredActionProposalIds(flow.id)) {
    register(ap, '');
  }

  const sortedApIds = [...sourcesByApId.keys()].sort(compareApIds);
  for (const apId of sortedApIds) {
    const record = loadActionProposalRecord(flow.id, apId);
    const linkedFrom = [...(sourcesByApId.get(apId) ?? [])].join(', ');
    const sheet: WorkbookSheet = {
      name: sanitizeSheetName(apId, usedNames),
      rows: [],
      headerRow: 0,
    };
    addIdentity(sheet, flow, `Action Proposal: ${apId}`);
    sheet.rows.push(['Action Proposal No.', apId]);
    sheet.rows.push(['Linked From', linkedFrom]);
    sheet.rows.push(['Action Proposal Name', record?.actionProposalName ?? '']);
    sheet.rows.push(['Originator', record?.originator ?? '']);
    sheet.rows.push(['Problem', record?.problem ?? '']);
    sheet.rows.push(['Problem Description', record?.problemDescription ?? '']);
    sheet.rows.push(['Root Cause', record?.rootCause ?? '']);
    sheet.rows.push(['Root Cause Category', record?.rootCauseCategory ?? '']);
    sheet.rows.push(['Phase Originated', record?.phaseOriginated ?? '']);
    sheet.rows.push(['Phase Found', record?.phaseFound ?? '']);
    sheet.rows.push(['Implementation Strategy', record?.implementationStrategy ?? '']);
    sheet.rows.push(['Step of Action Proposal', record?.stepOfActionProposal ?? '']);
    sheet.rows.push(['Action Proposal Status', record?.status ?? 'Open']);
    sheets.push(sheet);
  }
}

export function createFlowWorkbook(flow: FlowDetail): FlowWorkbook {
  const sheets: WorkbookSheet[] = [];
  const usedNames = new Set<string>();

  // Steps 1–5 (1 sheet per step; Step 4 includes all selected analysis techniques)
  addStep1ScopeSheet(sheets, flow, usedNames);
  addStep2ProblemSheet(sheets, flow, usedNames);
  addStep3GroupingSheet(sheets, flow, usedNames);
  addStep4CalculationSheet(sheets, flow, usedNames);
  addStep5SelectionSheet(sheets, flow, usedNames);

  // Step 6: shared CAR Information + separate sheet per selected Root Cause method
  const selectedStep6Methods = loadSelectedStep6Methods(flow);
  const backendItemsFor = (method: RootCauseMethod) =>
    flow.rootCause?.current?.method === method ? flow.rootCause.current.items : [];

  const fishboneDiagrams = loadFishboneDiagrams(flow, backendItemsFor('FISHBONE'));
  const fishboneDetails = loadFishboneDetails(flow, fishboneDiagrams);
  const fiveWhysState = loadFiveWhysState(flow, backendItemsFor('FIVE_WHYS'));
  const fiveWhysDetails = loadFiveWhysDetails(flow, fiveWhysState);
  const fmeaRows = loadFmeaRows(flow, backendItemsFor('FMEA'));

  addStep6CarInfoSheet(sheets, flow, selectedStep6Methods, usedNames);

  if (selectedStep6Methods.includes('FISHBONE')) {
    addStep6FishboneSheet(sheets, flow, fishboneDiagrams, fishboneDetails, usedNames);
  }
  if (selectedStep6Methods.includes('FIVE_WHYS')) {
    addStep6FiveWhysSheet(sheets, flow, fiveWhysState, fiveWhysDetails, usedNames);
  }
  if (selectedStep6Methods.includes('FMEA')) {
    addStep6FmeaSheet(sheets, flow, fmeaRows, usedNames);
  }

  // Separate sheet per Action Proposal (AP#01, AP#02, ...)
  addActionProposalSheets(sheets, flow, fishboneDetails, fiveWhysDetails, fmeaRows, usedNames);

  return { sheets };
}

function xmlEscape(text: string): string {
  const validText = Array.from(text).filter((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code >= 32 && (code < 0xd800 || code > 0xdfff) && code !== 0xfffe && code !== 0xffff;
  }).join('');
  return validText.replace(/[<>&"']/g, (character) => {
    switch (character) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '"': return '&quot;';
      default: return '&apos;';
    }
  });
}

function columnName(index: number): string {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function cellXml(reference: string, value: CellValue): string {
  if (typeof value === 'boolean') {
    return `<c r="${reference}" t="b"><v>${value ? '1' : '0'}</v></c>`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${reference}"><v>${String(value)}</v></c>`;
  }
  const text = xmlEscape(String(value));
  return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function worksheetXml(sheet: WorkbookSheet): string {
  const lastColumn = Math.max(1, ...sheet.rows.map((row) => row.length));
  const lastRow = Math.max(1, sheet.headerRow, sheet.rows.length);
  const endCell = `${columnName(lastColumn - 1)}${String(lastRow)}`;
  const rows = sheet.rows.map((cells, rowIndex) => {
    const rowNumber = rowIndex + 1;
    const cellValues = cells.map((cell, cellIndex) => cellXml(`${columnName(cellIndex)}${String(rowNumber)}`, cell)).join('');
    return `<row r="${String(rowNumber)}">${cellValues}</row>`;
  }).join('');

  let sheetViews = `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
  let autoFilter = '';
  if (sheet.headerRow > 0) {
    const topLeft = `${columnName(0)}${String(sheet.headerRow + 1)}`;
    const filterRange = `A${String(sheet.headerRow)}:${columnName(lastColumn - 1)}${String(lastRow)}`;
    sheetViews =
      `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${String(sheet.headerRow)}" topLeftCell="${topLeft}" activePane="bottomLeft" state="frozen"/>`
      + `<selection pane="bottomLeft" activeCell="${topLeft}" sqref="${topLeft}"/></sheetView></sheetViews>`;
    autoFilter = `<autoFilter ref="${filterRange}"/>`;
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<dimension ref="A1:${endCell}"/>`
    + sheetViews
    + `<sheetData>${rows}</sheetData>${autoFilter}`
    + `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>`
    + `</worksheet>`;
}

function workbookFiles(workbook: FlowWorkbook): Record<string, Uint8Array> {
  const contentTypes = workbook.sheets.map((_, index) =>
    `<Override PartName="/xl/worksheets/sheet${String(index + 1)}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('');
  const sheets = workbook.sheets.map((sheet, index) =>
    `<sheet name="${xmlEscape(sheet.name)}" sheetId="${String(index + 1)}" r:id="rId${String(index + 1)}"/>`,
  ).join('');
  const relationships = workbook.sheets.map((_, index) =>
    `<Relationship Id="rId${String(index + 1)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${String(index + 1)}.xml"/>`,
  ).join('');
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
      + `<Default Extension="xml" ContentType="application/xml"/>`
      + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
      + contentTypes
      + `</Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
      + `</Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
      + `<bookViews><workbookView/></bookViews><sheets>${sheets}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}</Relationships>`,
    ),
  };
  workbook.sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${String(index + 1)}.xml`] = strToU8(worksheetXml(sheet));
  });
  return files;
}

export function flowWorkbookBytes(flow: FlowDetail): Uint8Array {
  return zipSync(workbookFiles(createFlowWorkbook(flow)), { level: 6 });
}

export function flowWorkbookFilename(flow: FlowDetail): string {
  const safeTitle = flow.title
    .replace(/[^a-zA-Z0-9\u0E00-\u0E7F._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const code = formatCarCode(flow.code);
  return `${code}${safeTitle ? `-${safeTitle}` : ''}.xlsx`;
}

export function downloadFlowWorkbook(flow: FlowDetail): void {
  const bytes = flowWorkbookBytes(flow);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: MIME_TYPE });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = flowWorkbookFilename(flow);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
