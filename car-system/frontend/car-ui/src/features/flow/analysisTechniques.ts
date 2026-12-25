/**
 * เทคนิควิเคราะห์แบบเลือกได้หลายรายการสำหรับขั้นที่ 1 และแสดงผลแบบไดนามิกในขั้นที่ 4.
 */
import { readStorageJson, writeStorageJson } from '../../lib/storage';
import { FLOW_STORAGE_KEYS } from './flowConstants';
import { emitWorkspaceChanged } from './workspaceSyncBus';

export type AnalysisTechnique = 'PICK_CHART' | 'FMEA' | 'HISTOGRAM' | 'PARETO';

export interface AnalysisTechniqueOption {
  id: AnalysisTechnique;
  label: string;
  description: string;
}

const PARETO_OPTION: AnalysisTechniqueOption = {
  id: 'PARETO',
  label: 'Pareto',
  description: 'Pareto Chart (Vital Few · ปรับสัดส่วนได้)',
};

export const MANDATORY_ANALYSIS_TECHNIQUE: AnalysisTechnique = 'FMEA';

export const ANALYSIS_TECHNIQUES: readonly AnalysisTechniqueOption[] = [
  {
    id: 'FMEA',
    label: 'FMEA',
    description: 'Failure Mode and Effects Analysis / RPN',
  },
  {
    id: 'PICK_CHART',
    label: 'PICK Chart',
    description: 'Impact vs. Effort Matrix',
  },
  {
    id: 'HISTOGRAM',
    label: 'Histogram',
    description: 'Frequency distribution across problem groups',
  },
  PARETO_OPTION,
] as const;

export const OPTIONAL_ANALYSIS_TECHNIQUES: readonly AnalysisTechniqueOption[] =
  ANALYSIS_TECHNIQUES.filter((t) => t.id !== MANDATORY_ANALYSIS_TECHNIQUE);

export const DEFAULT_ANALYSIS_TECHNIQUES: readonly AnalysisTechnique[] = [MANDATORY_ANALYSIS_TECHNIQUE];

const VALID_IDS = new Set<string>(ANALYSIS_TECHNIQUES.map((t) => t.id));

export function isAnalysisTechnique(value: string): value is AnalysisTechnique {
  return VALID_IDS.has(value);
}

/**
 * จัดเรียงเทคนิควิเคราะห์โดยบังคับให้ FMEA อยู่ตำแหน่งแรก (index 0) เสมอ
 * ตามด้วยเทคนิคเสริมอื่นๆ ที่ผู้ใช้เลือกแบบไม่ซ้ำกัน.
 */
export function normalizeSelectedTechniques(values: readonly string[] | null | undefined): AnalysisTechnique[] {
  const seen = new Set<AnalysisTechnique>([MANDATORY_ANALYSIS_TECHNIQUE]);
  const out: AnalysisTechnique[] = [MANDATORY_ANALYSIS_TECHNIQUE];
  if (!values) return out;
  for (const v of values) {
    if (isAnalysisTechnique(v) && !seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

export function getTechniqueOption(id: AnalysisTechnique): AnalysisTechniqueOption {
  return ANALYSIS_TECHNIQUES.find((t) => t.id === id) ?? PARETO_OPTION;
}

export function formatSelectedTechniques(techniques: readonly AnalysisTechnique[]): string {
  const normalized = normalizeSelectedTechniques(techniques);
  return normalized.map((t) => getTechniqueOption(t).label).join(', ');
}

export function loadSelectedTechniques(flowId: string): AnalysisTechnique[] {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.selectedTechniques}${flowId}`);
  if (!Array.isArray(parsed)) return [...DEFAULT_ANALYSIS_TECHNIQUES];
  return normalizeSelectedTechniques(parsed.filter((item): item is string => typeof item === 'string'));
}

export function saveSelectedTechniques(flowId: string, techniques: readonly AnalysisTechnique[]): void {
  const normalized = normalizeSelectedTechniques(techniques);
  writeStorageJson(`${FLOW_STORAGE_KEYS.selectedTechniques}${flowId}`, normalized);
  emitWorkspaceChanged(flowId);
}
