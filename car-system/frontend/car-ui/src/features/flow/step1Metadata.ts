import type { CarLevel } from '../../api/types';
import { emitWorkspaceChanged } from './workspaceSyncBus';

export type ProblemType = 'SINGLE_PROBLEM' | 'PROBLEM_COLLECTION';

export const PROCESS_OPTIONS = ['WIP-SE', 'WIP-PM', 'WIP-MAS', 'WIP-PR', 'WIP-PPQA'] as const;
export type ProcessType = (typeof PROCESS_OPTIONS)[number];

export interface Step1Metadata {
  problemType: ProblemType;
  process: ProcessType | null;
  selectedProjects: string[];
  periodFrom: string;
  periodTo: string;
  singleProblemName?: string;
  singleProblemCategory?: string;
  singleProblemDescription?: string;
  singleProblemFrequency?: string;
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
    periodFrom: '',
    periodTo: '',
    singleProblemName: '',
    singleProblemCategory: '',
    singleProblemDescription: '',
    singleProblemFrequency: '1',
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
    const periodFrom = typeof rec.periodFrom === 'string' ? rec.periodFrom : '';
    const periodTo = typeof rec.periodTo === 'string' ? rec.periodTo : '';
    const singleProblemName = typeof rec.singleProblemName === 'string' ? rec.singleProblemName : '';
    const singleProblemCategory = typeof rec.singleProblemCategory === 'string' ? rec.singleProblemCategory : '';
    const singleProblemDescription = typeof rec.singleProblemDescription === 'string' ? rec.singleProblemDescription : '';
    const singleProblemFrequency = typeof rec.singleProblemFrequency === 'string' ? rec.singleProblemFrequency : '1';
    return {
      problemType,
      process,
      selectedProjects,
      periodFrom,
      periodTo,
      singleProblemName,
      singleProblemCategory,
      singleProblemDescription,
      singleProblemFrequency,
    };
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
  emitWorkspaceChanged(flowId);
}
