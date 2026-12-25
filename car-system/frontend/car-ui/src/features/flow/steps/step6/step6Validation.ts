import type { RootCauseMethod } from '../../../../api/flowTypes';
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

/**
 * ตรวจความพร้อมของขั้นที่ 6 (วิเคราะห์สาเหตุราก):
 * ผ่อนปรนให้บันทึกได้แม้ยังกรอกคอลัมน์ไม่ครบทุกช่องใน Detail Summary / Fishbone / 5 Whys / FMEA
 * และอนุญาตให้บันทึกได้โดยไม่ต้องสร้าง Action Proposal (AP) ก่อน — บังคับเพียงต้องเลือกวิธีอย่างน้อย 1 วิธี.
 */
export function validateStep6Completion(input: Step6ValidationInput): Step6ValidationReport {
  const generalIssues: string[] = [];
  if (input.selectedMethods.length === 0) {
    generalIssues.push('กรุณาเลือกวิธีวิเคราะห์สาเหตุรากอย่างน้อย 1 วิธี');
  }

  return {
    isValid: generalIssues.length === 0,
    generalIssues,
    methodResults: [],
    issuesByMethod: {},
    firstIncompleteMethod: null,
  };
}
