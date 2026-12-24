import { METHOD_LABEL, type RootCauseMethod } from '../../../../api/flowTypes';
import type {
  CarSummaryDetailRow,
  FishboneByGroup,
  FiveWhysState,
  FmeaTableRow,
} from './types';

export interface Step6ValidationInput {
  selectedMethods: readonly RootCauseMethod[];
  fishboneDiagrams: FishboneByGroup;
  fishboneDetails: readonly CarSummaryDetailRow[];
  fiveWhysState: FiveWhysState;
  fiveWhysDetails: readonly CarSummaryDetailRow[];
  fmeaRows: readonly FmeaTableRow[];
  fmeaSelectedInStep4: boolean;
}

export interface Step6MethodValidationResult {
  method: RootCauseMethod;
  label: string;
  issues: string[];
}

export interface Step6ValidationReport {
  isValid: boolean;
  generalIssues: string[];
  methodResults: Step6MethodValidationResult[];
  issuesByMethod: Partial<Record<RootCauseMethod, string[]>>;
  firstIncompleteMethod: RootCauseMethod | null;
}

function isValidScaleScore(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

function validateSummaryTable(
  rows: readonly CarSummaryDetailRow[],
  issues: string[],
): void {
  if (rows.length === 0) {
    issues.push('ตารางสรุปข้อมูลวิเคราะห์สาเหตุยังไม่มีรายการ');
    return;
  }
  const missingTopic = rows.filter((r) => !r.topic.trim()).length;
  const missingRootCause = rows.filter((r) => !r.rootCause.trim()).length;
  if (missingTopic > 0) {
    issues.push(`ตารางสรุปยังไม่ได้กรอก Problem/CAR Topic จำนวน ${String(missingTopic)} แถว`);
  }
  if (missingRootCause > 0) {
    issues.push(`ตารางสรุปยังไม่ได้กรอก Root Cause จำนวน ${String(missingRootCause)} แถว`);
  }
}

function validateFishbone(
  diagrams: FishboneByGroup,
  details: readonly CarSummaryDetailRow[],
): string[] {
  const issues: string[] = [];
  const list = Object.values(diagrams);
  if (list.length === 0) {
    issues.push('ยังไม่มีแผนผังก้างปลา (Fishbone)');
  } else {
    const emptyDiagrams = list.filter(
      (d) => !d.branches.some((b) => b.causes.some((c) => c.text.trim().length > 0)),
    );
    if (emptyDiagrams.length > 0) {
      const names = emptyDiagrams.map((d) => d.categoryName).join(', ');
      issues.push(`ยังไม่มีสาเหตุในแผนผังก้างปลา (${names})`);
    }
  }
  validateSummaryTable(details, issues);
  return issues;
}

function validateFiveWhys(
  state: FiveWhysState,
  details: readonly CarSummaryDetailRow[],
): string[] {
  const issues: string[] = [];
  const entries =
    state.byGroup && Object.keys(state.byGroup).length > 0
      ? Object.values(state.byGroup)
      : [{ problemStatement: state.problemStatement, steps: state.steps }];

  let emptyChainCount = 0;
  let missingFinalRootCauseCount = 0;

  for (const entry of entries) {
    const steps = entry.steps;
    const filledCount = steps.filter((s) => s.answer.trim().length > 0).length;
    if (filledCount === 0) {
      emptyChainCount += 1;
    } else {
      const lastStep = steps[steps.length - 1];
      if (!lastStep || lastStep.answer.trim().length === 0) {
        missingFinalRootCauseCount += 1;
      }
    }
  }

  if (emptyChainCount > 0) {
    issues.push(
      entries.length > 1
        ? `ยังไม่ได้กรอกคำตอบในแผนภาพ 5 Whys จำนวน ${String(emptyChainCount)} หมวด`
        : 'ยังไม่ได้กรอกคำตอบในแผนภาพ 5 Whys',
    );
  }
  if (missingFinalRootCauseCount > 0) {
    issues.push(
      entries.length > 1
        ? `ยังไม่ได้กรอกสาเหตุรากในขั้นสุดท้ายของ 5 Whys จำนวน ${String(missingFinalRootCauseCount)} หมวด`
        : 'ยังไม่ได้กรอกสาเหตุรากในขั้นสุดท้ายของ 5 Whys',
    );
  }

  validateSummaryTable(details, issues);
  return issues;
}

function validateFmea(
  rows: readonly FmeaTableRow[],
  fmeaSelectedInStep4: boolean,
): string[] {
  const issues: string[] = [];
  if (rows.length === 0) {
    issues.push('ยังไม่มีรายการ FMEA (กด "ให้ระบบสร้างทั้งหมด" หรือ "+ เพิ่มรายการ")');
    return issues;
  }

  let missingInitialSod = 0;
  let missingFailureMode = 0;
  let missingRootCause = 0;
  let missingActionProposal = 0;
  let missingRecalcRpn = 0;

  for (const row of rows) {
    if (
      !isValidScaleScore(row.severity) ||
      !isValidScaleScore(row.occurrence) ||
      !isValidScaleScore(row.detection)
    ) {
      missingInitialSod += 1;
    }
    if (!row.failureMode.trim()) {
      missingFailureMode += 1;
    }
    if (!row.cause.trim()) {
      missingRootCause += 1;
    }
    if (fmeaSelectedInStep4) {
      if (row.actionProposals.length === 0) {
        missingActionProposal += 1;
      }
      if (
        !isValidScaleScore(row.recalcSeverity) ||
        !isValidScaleScore(row.recalcOccurrence) ||
        !isValidScaleScore(row.recalcDetection)
      ) {
        missingRecalcRpn += 1;
      }
    }
  }

  if (missingInitialSod > 0) {
    issues.push(`ยังขาดค่า S, O, D (1–10) จำนวน ${String(missingInitialSod)} แถว`);
  }
  if (missingFailureMode > 0) {
    issues.push(`ยังไม่ได้กรอก Potential Failure Mode จำนวน ${String(missingFailureMode)} แถว`);
  }
  if (missingRootCause > 0) {
    issues.push(`ยังไม่ได้กรอก Root Cause(s) จำนวน ${String(missingRootCause)} แถว`);
  }
  if (missingActionProposal > 0) {
    issues.push(`ยังไม่ได้เชื่อม Action Proposal (AP#XX) จำนวน ${String(missingActionProposal)} แถว`);
  }
  if (missingRecalcRpn > 0) {
    issues.push(`ยังขาดค่า Re-Calculate RPN (S, O, E) จำนวน ${String(missingRecalcRpn)} แถว`);
  }

  return issues;
}

/**
 * ตรวจความครบถ้วนของวิธีวิเคราะห์สาเหตุรากทุกวิธีที่เลือกในขั้นที่ 6 ก่อนบันทึกและไปขั้นถัดไป.
 */
export function validateStep6Completion(input: Step6ValidationInput): Step6ValidationReport {
  const generalIssues: string[] = [];
  if (input.selectedMethods.length === 0) {
    generalIssues.push('กรุณาเลือกวิธีวิเคราะห์สาเหตุรากอย่างน้อย 1 วิธี');
  }

  const methodResults: Step6MethodValidationResult[] = [];
  const issuesByMethod: Partial<Record<RootCauseMethod, string[]>> = {};

  for (const method of input.selectedMethods) {
    const issues =
      method === 'FISHBONE'
        ? validateFishbone(input.fishboneDiagrams, input.fishboneDetails)
        : method === 'FIVE_WHYS'
          ? validateFiveWhys(input.fiveWhysState, input.fiveWhysDetails)
          : validateFmea(input.fmeaRows, input.fmeaSelectedInStep4);

    if (issues.length > 0) {
      issuesByMethod[method] = issues;
      methodResults.push({
        method,
        label: METHOD_LABEL[method],
        issues,
      });
    }
  }

  const firstIncompleteMethod = methodResults[0]?.method ?? null;
  const isValid = generalIssues.length === 0 && methodResults.length === 0;

  return {
    isValid,
    generalIssues,
    methodResults,
    issuesByMethod,
    firstIncompleteMethod,
  };
}
