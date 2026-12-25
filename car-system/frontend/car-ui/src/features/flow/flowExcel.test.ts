import { strFromU8, unzipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/node';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FlowDetail } from '../../api/flowTypes';
import { writeStorageJson } from '../../lib/storage';
import { saveSelectedTechniques } from './analysisTechniques';
import { FLOW_STORAGE_KEYS } from './flowConstants';
import { createFlowWorkbook, flowWorkbookBytes, flowWorkbookFilename } from './flowExcel';
import { saveStep1Metadata } from './step1Metadata';
import { saveFmeaScores, savePickAssignments, savePrimaryTechnique } from './steps/step4/step4Storage';
import {
  saveCarInformation,
  saveFishboneDetails,
  saveFiveWhysDetails,
  saveFmeaRows,
} from './steps/step6/step6Storage';

const flow: FlowDetail = {
  id: 'flow-1',
  code: 'CAR-2026-001',
  title: 'Packaging defects',
  level: 'PROJECT',
  scope: { level: 'PROJECT', mode: 'PROJECTS', projectCodes: ['PRJ-A'], from: null, to: null },
  technique: 'PARETO',
  alpha: 0.05,
  problems: [{
    id: 'P-1',
    name: 'Broken seal',
    category: 'Packaging',
    projectCode: 'PRJ-A',
    projectId: 'PRJ-A',
    description: 'Seal is open',
    frequency: 4,
    weight: '2.5',
  }],
  columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight'],
  groups: [{ id: 'G-1', name: 'Packaging', problemIds: ['P-1'], origin: 'USER' }],
  weights: { 'G-1': 2.5 },
  selection: {
    groupIds: ['G-1'],
    recommendedGroupId: 'G-1',
    followsResult: true,
    reason: 'Highest score',
  },
  rootCause: {
    system: null,
    current: {
      method: 'FISHBONE',
      items: [{
        id: 'RC-1',
        source: 'USER_ADDED',
        category: 'METHOD',
        cause: 'Seal temperature is low',
        level: null,
        question: null,
        answer: null,
        failureMode: null,
        effect: null,
        severity: null,
        occurrence: null,
        detection: null,
        rpn: null,
      }],
    },
    generator: null,
    note: null,
    generatedAt: null,
  },
  causes: [],
  actions: [],
  actionsConfirmed: false,
  effectiveness: null,
  completedStep: 6,
  version: 3,
  createdBy: 'user-1',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  analysis: {
    technique: 'PARETO',
    scores: [{ groupId: 'G-1', name: 'Packaging', frequency: 4, weight: 2.5, score: 10 }],
    pareto: {
      points: [{ groupId: 'G-1', name: 'Packaging', frequency: 4, weight: 2.5, score: 10, percent: 100, cumulativePercent: 100, vitalFew: true }],
      totalScore: 10,
      threshold: 80,
      message: null,
    },
    chiSquare: null,
    recommendedGroupId: 'G-1',
    recommendationReason: 'Highest score',
  },
  proposal: null,
  canEdit: true,
  llmAvailable: false,
};

function requiredFile(files: Record<string, Uint8Array>, path: string): Uint8Array {
  const file = files[path];
  if (!file) throw new Error(`Missing workbook file ${path}`);
  return file;
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('CAR Flow workbook export (Steps 1–6 + Separate Step 6 Methods + Action Proposals)', () => {
  it('แยกชีตตามขั้น 1–6 รวมทุกเทคนิคในขั้น 4 แยกชีตแต่ละวิธีในขั้น 6 และแยกชีตแต่ละ Action Proposal', async () => {
    saveStep1Metadata(flow.id, {
      problemType: 'PROBLEM_COLLECTION',
      process: 'WIP-SE',
      selectedProjects: ['PRJ-A'],
      periodFrom: '2026-01-01',
      periodTo: '2026-12-01',
    });
    saveSelectedTechniques(flow.id, ['PARETO', 'FMEA', 'PICK_CHART']);
    savePrimaryTechnique(flow.id, 'PARETO');
    saveFmeaScores(flow.id, { 'G-1': { severity: 8, occurrence: 5, detection: 4 } });
    savePickAssignments(flow.id, { 'G-1': 'IMPLEMENT' });

    writeStorageJson(`${FLOW_STORAGE_KEYS.step6Methods}${flow.id}`, ['FISHBONE', 'FIVE_WHYS', 'FMEA']);
    saveCarInformation(flow.id, {
      productProjectName: 'PRJ-A',
      carTopic: 'Reduce packaging seal defects',
      issueId: 'IS-100',
      meetingDate: '2026-12-10',
      attendeesCount: '4',
      durationMinutes: '60',
      members: [{ id: 'm1', name: 'Somchai', role: 'QA Lead' }],
    });
    saveFishboneDetails(flow.id, [{
      id: 'fb-1',
      topic: 'Packaging',
      category: 'วิธีการ (Method)',
      rootCause: 'Seal temperature is low',
      solution: 'Calibrate sealer',
      actionLevel: 'Project',
      actionProposals: ['AP#01'],
      actionStatus: 'Open',
      actionDate: '2026-12-20',
      owner: 'Somchai',
    }]);
    saveFiveWhysDetails(flow.id, [{
      id: 'fw-1',
      topic: 'Packaging',
      category: '5 Whys',
      rootCause: 'No temperature checklist',
      solution: 'Create checklist',
      actionLevel: 'Project',
      actionProposals: ['AP#02'],
      actionStatus: 'In Progress',
      actionDate: '2026-12-25',
      owner: 'Suda',
    }]);
    saveFmeaRows(flow.id, [{
      id: 'fmea-1',
      groupId: 'G-1',
      processStep: 'Packaging',
      failureMode: 'Broken seal',
      effect: 'Product leak',
      severity: 8,
      cause: 'Seal temperature is low',
      occurrence: 5,
      detection: 4,
      actionProposals: ['AP#03'],
      recalcSeverity: 4,
      recalcOccurrence: 2,
      recalcDetection: 2,
    }]);
    writeStorageJson(`${FLOW_STORAGE_KEYS.actionProposal}${flow.id}:AP#01`, {
      apId: 'AP#01',
      actionProposalName: 'Calibrate Sealer Weekly',
      originator: 'Somchai',
      problem: 'Broken seal',
      problemDescription: 'Seal opens during shipping',
      rootCause: 'Seal temperature is low',
      rootCauseCategory: 'Method',
      phaseOriginated: 'Production',
      phaseFound: 'QA',
      implementationStrategy: 'Weekly calibration schedule',
      stepOfActionProposal: '1. Inspect heater 2. Log temp',
      status: 'In Progress',
    });

    const workbook = createFlowWorkbook(flow);
    expect(workbook.sheets.map((s) => s.name)).toEqual([
      'Step 1 Scope & Setup',
      'Step 2 Problem Table',
      'Step 3 Problem Grouping',
      'Step 4 Calculation & Analysis',
      'Step 5 Problem Selection',
      'Step 6 CAR Information',
      'Step 6 - Fishbone (6M)',
      'Step 6 - 5 Whys',
      'Step 6 - FMEA',
      'AP#01',
      'AP#02',
      'AP#03',
    ]);

    // ตรวจว่า Step 4 รวม Pareto + FMEA + Pick Chart อยู่ในชีตเดียวกัน
    const step4 = workbook.sheets.find((s) => s.name === 'Step 4 Calculation & Analysis');
    expect(step4?.rows.some((r) => r[0] === 'FMEA (Step 4)')).toBe(true);
    expect(step4?.rows.some((r) => r[0] === 'PICK chart (Step 4)')).toBe(true);

    // ตรวจว่า AP#01 มีรายละเอียดครบ
    const ap1 = workbook.sheets.find((s) => s.name === 'AP#01');
    expect(ap1?.rows.some((r) => r[0] === 'Action Proposal Name' && r[1] === 'Calibrate Sealer Weekly')).toBe(true);
    expect(ap1?.rows.some((r) => r[0] === 'Linked From' && r[1] === 'Fishbone (6M)')).toBe(true);

    // ตรวจว่าไฟล์ .xlsx อ่านกลับด้วย readXlsxFile ได้ทุกชีตโดยไม่เสีย
    const bytes = flowWorkbookBytes(flow);
    const files = unzipSync(bytes);
    const workbookXml = strFromU8(requiredFile(files, 'xl/workbook.xml'));
    expect(workbookXml).toContain('Step 1 Scope &amp; Setup');
    expect(workbookXml).toContain('Step 6 - Fishbone (6M)');
    expect(workbookXml).toContain('AP#01');

    const parsed = await readXlsxFile(bytes);
    expect(parsed.map((sheet) => sheet.sheet)).toEqual(workbook.sheets.map((sheet) => sheet.name));
    expect(parsed[1]?.data[5]).toEqual(['P-1', 'Broken seal', 'Packaging', 'Seal is open', 4, '2.5', null, 'PRJ-A']);
  });

  it('รองรับการส่งออกแม้ข้อมูลบางขั้นยังไม่ครบ และตั้งชื่อไฟล์ตามรหัสและชื่อ CAR', () => {
    const incomplete = createFlowWorkbook({
      ...flow,
      problems: [],
      groups: [],
      analysis: null,
      selection: null,
      rootCause: null,
    });

    expect(incomplete.sheets.map((s) => s.name)).toEqual([
      'Step 1 Scope & Setup',
      'Step 2 Problem Table',
      'Step 3 Problem Grouping',
      'Step 4 Calculation & Analysis',
      'Step 5 Problem Selection',
      'Step 6 CAR Information',
      'Step 6 - Fishbone (6M)',
    ]);
    expect(flowWorkbookFilename(flow)).toBe('CAR-2026-001-Packaging-defects.xlsx');
  });
});
