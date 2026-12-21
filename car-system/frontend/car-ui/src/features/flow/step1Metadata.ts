import type { CarLevel } from '../../api/types';

export type ProblemType = 'SINGLE_PROBLEM' | 'PROBLEM_COLLECTION';

export const PROCESS_OPTIONS = ['WIP-SE', 'WIP-PM', 'WIP-MAS', 'WIP-PR', 'WIP-PPQA'] as const;
export type ProcessType = (typeof PROCESS_OPTIONS)[number];

export interface Step1Metadata {
  problemType: ProblemType;
  process: ProcessType | null;
  selectedProjects: string[];
}

export const PROBLEM_TYPE_LABEL: Record<ProblemType, string> = {
  SINGLE_PROBLEM: 'Single Problem',
  PROBLEM_COLLECTION: 'Problem Collection',
};

const STORAGE_PREFIX = 'car-flow:step1-meta:';
const VALID_PROCESSES = new Set<string>(PROCESS_OPTIONS);

export function defaultStep1Metadata(level: CarLevel, projectCodes: readonly string[] = []): Step1Metadata {
  return {
    problemType: level === 'ORGANIZATION' ? 'PROBLEM_COLLECTION' : 'SINGLE_PROBLEM',
    process: null,
    selectedProjects: [...projectCodes],
  };
}

export function loadStep1Metadata(flowId: string, level: CarLevel, fallbackProjects: readonly string[] = []): Step1Metadata {
  const defaults = defaultStep1Metadata(level, fallbackProjects);
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${flowId}`);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaults;
    const rec = parsed as Record<string, unknown>;
    const problemType: ProblemType =
      level === 'ORGANIZATION'
        ? 'PROBLEM_COLLECTION'
        : rec.problemType === 'PROBLEM_COLLECTION' || rec.problemType === 'SINGLE_PROBLEM'
          ? rec.problemType
          : defaults.problemType;
    const process: ProcessType | null =
      typeof rec.process === 'string' && VALID_PROCESSES.has(rec.process) ? (rec.process as ProcessType) : null;
    const selectedProjects = Array.isArray(rec.selectedProjects)
      ? rec.selectedProjects.filter((item): item is string => typeof item === 'string')
      : defaults.selectedProjects;
    return { problemType, process, selectedProjects };
  } catch {
    return defaults;
  }
}

export function saveStep1Metadata(flowId: string, meta: Step1Metadata): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${flowId}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
