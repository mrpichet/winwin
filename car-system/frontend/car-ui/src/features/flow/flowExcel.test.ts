import { strFromU8, unzipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/node';
import { describe, expect, it } from 'vitest';
import type { FlowDetail } from '../../api/flowTypes';
import { createFlowWorkbook, flowWorkbookBytes, flowWorkbookFilename } from './flowExcel';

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
  selection: null,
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
  effectiveness: {
    measures: [{
      id: 'M-1',
      metric: 'Defect rate',
      before: 4,
      after: 1,
      lowerIsBetter: true,
      improved: true,
      changePercent: 75,
    }],
    checkedOn: '2026-12-01',
    conclusion: 'Improved',
    effective: true,
  },
  completedStep: 9,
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

function rowValue(sheet: { rows: Array<Array<string | number | boolean>> }, row: number, column: number) {
  return sheet.rows[row - 1]?.[column - 1];
}

function requiredSheet(workbook: ReturnType<typeof createFlowWorkbook>, index: number) {
  const sheet = workbook.sheets[index];
  if (!sheet) throw new Error(`Missing workbook sheet ${String(index + 1)}`);
  return sheet;
}

function requiredFile(files: Record<string, Uint8Array>, path: string): Uint8Array {
  const file = files[path];
  if (!file) throw new Error(`Missing workbook file ${path}`);
  return file;
}

describe('CAR Flow workbook export', () => {
  it('creates one workbook with the four stage sheets and keeps their data relationships', async () => {
    const workbook = createFlowWorkbook(flow);

    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual([
      'Step 2 Problem Table',
      'Step 4 Calculation & Analysis',
      'Step 6 Root Cause Analysis',
      'Step 9 Effectiveness Check',
    ]);
    const problems = requiredSheet(workbook, 0);
    expect(problems.rows[4]).toContain('Problem Name');
    expect(problems.rows[4]).toContain('Frequency');
    expect(problems.rows[4]).toContain('Weight');
    expect(rowValue(problems, 6, 2)).toBe('Broken seal');
    expect(rowValue(problems, 6, 6)).toBe('2.5');

    const calculation = requiredSheet(workbook, 1);
    expect(rowValue(calculation, 20, 1)).toBe('Group ID');
    expect(rowValue(calculation, 21, 1)).toBe('G-1');
    expect(rowValue(calculation, 21, 3)).toBe('P-1');
    expect(rowValue(calculation, 21, 6)).toBe(10);

    const rootCause = requiredSheet(workbook, 2);
    expect(rowValue(rootCause, 11, 2)).toBe('USER_ADDED');
    expect(rowValue(rootCause, 11, 4)).toBe('Seal temperature is low');

    const effectiveness = requiredSheet(workbook, 3);
    expect(rowValue(effectiveness, 10, 1)).toBe('M-1');
    expect(rowValue(effectiveness, 10, 2)).toBe('Defect rate');

    const files = unzipSync(flowWorkbookBytes(flow));
    const workbookXml = strFromU8(requiredFile(files, 'xl/workbook.xml'));
    expect(workbookXml).toContain('Step 2 Problem Table');
    expect(workbookXml).toContain('Step 4 Calculation &amp; Analysis');
    expect(strFromU8(requiredFile(files, 'xl/worksheets/sheet1.xml'))).toContain('Problem Name');
    expect(strFromU8(requiredFile(files, 'xl/worksheets/sheet1.xml'))).toContain('Broken seal');

    const parsed = await readXlsxFile(flowWorkbookBytes(flow));
    expect(parsed.map((sheet) => sheet.sheet)).toEqual(workbook.sheets.map((sheet) => sheet.name));
    expect(parsed[0]?.data[5]).toEqual(['P-1', 'Broken seal', 'Packaging', 'Seal is open', 4, '2.5', 'PRJ-A']);
  });

  it('exports incomplete optional stage data and names the file with the CAR code and name', () => {
    const incomplete = createFlowWorkbook({
      ...flow,
      problems: [],
      analysis: null,
      rootCause: null,
      effectiveness: null,
    });

    expect(incomplete.sheets[0]?.rows[4]).toContain('Problem Name');
    expect(rowValue(requiredSheet(incomplete, 1), 20, 1)).toBe('Group ID');
    expect(rowValue(requiredSheet(incomplete, 2), 10, 1)).toBe('Item ID');
    expect(rowValue(requiredSheet(incomplete, 3), 9, 1)).toBe('Measure ID');
    expect(flowWorkbookFilename(flow)).toBe('CAR-2026-001-Packaging-defects.xlsx');
  });
});
