/**
 * เทคนิควิเคราะห์แบบเลือกได้หลายรายการสำหรับขั้นที่ 1 และแสดงผลแบบไดนามิกในขั้นที่ 4.
 */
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
  description: 'Pareto Chart (80/20 Vital Few)',
};

export const ANALYSIS_TECHNIQUES: readonly AnalysisTechniqueOption[] = [
  {
    id: 'PICK_CHART',
    label: 'Pick chart',
    description: 'Impact vs. Effort Matrix',
  },
  {
    id: 'FMEA',
    label: 'FMEA',
    description: 'Failure Mode and Effects Analysis / RPN',
  },
  {
    id: 'HISTOGRAM',
    label: 'Histogram',
    description: 'Frequency distribution across problem groups',
  },
  PARETO_OPTION,
] as const;

export const DEFAULT_ANALYSIS_TECHNIQUES: readonly AnalysisTechnique[] = ['PARETO'];

const VALID_IDS = new Set<string>(ANALYSIS_TECHNIQUES.map((t) => t.id));
const STORAGE_PREFIX = 'car-flow:selected-techniques:';

export function isAnalysisTechnique(value: string): value is AnalysisTechnique {
  return VALID_IDS.has(value);
}

export function normalizeSelectedTechniques(values: readonly string[] | null | undefined): AnalysisTechnique[] {
  if (!values) return [];
  const seen = new Set<AnalysisTechnique>();
  const out: AnalysisTechnique[] = [];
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
  if (techniques.length === 0) return '—';
  return techniques.map((t) => getTechniqueOption(t).label).join(', ');
}

export function loadSelectedTechniques(flowId: string): AnalysisTechnique[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${flowId}`);
    if (!raw) return [...DEFAULT_ANALYSIS_TECHNIQUES];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_ANALYSIS_TECHNIQUES];
    const normalized = normalizeSelectedTechniques(parsed.filter((item): item is string => typeof item === 'string'));
    return normalized.length > 0 ? normalized : [...DEFAULT_ANALYSIS_TECHNIQUES];
  } catch {
    return [...DEFAULT_ANALYSIS_TECHNIQUES];
  }
}

export function saveSelectedTechniques(flowId: string, techniques: readonly AnalysisTechnique[]): void {
  const normalized = normalizeSelectedTechniques(techniques);
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${flowId}`, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  emitWorkspaceChanged(flowId);
}
