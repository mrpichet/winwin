import type { CarLevel } from '../../api/types';
import { readStorageJson, writeStorageJson } from '../../lib/storage';
import { FLOW_STORAGE_KEYS, PROCESS_OPTIONS, type ProcessType } from './flowConstants';
import { emitWorkspaceChanged } from './workspaceSyncBus';

export { PROCESS_OPTIONS, type ProcessType };
export type ProblemType = 'SINGLE_PROBLEM' | 'PROBLEM_COLLECTION';

export interface Step1Metadata {
  problemType: ProblemType;
  process: ProcessType | null;
  product?: string;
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

const VALID_PROCESSES = new Set<string>(PROCESS_OPTIONS);

export function defaultStep1Metadata(level: CarLevel, projectCodes: readonly string[] = []): Step1Metadata {
  return {
    problemType: level === 'ORGANIZATION' ? 'PROBLEM_COLLECTION' : 'SINGLE_PROBLEM',
    process: null,
    product: '',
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
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step1Meta}${flowId}`);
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
  const product = typeof rec.product === 'string' ? rec.product : '';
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
    product,
    selectedProjects,
    periodFrom,
    periodTo,
    singleProblemName,
    singleProblemCategory,
    singleProblemDescription,
    singleProblemFrequency,
  };
}

export function saveStep1Metadata(flowId: string, meta: Step1Metadata): void {
  writeStorageJson(`${FLOW_STORAGE_KEYS.step1Meta}${flowId}`, meta);
  emitWorkspaceChanged(flowId);
}
