import {
  readStorageJson,
  readStorageString,
  removeStorageKey,
  writeStorageJson,
  writeStorageString,
} from '../../../../lib/storage';
import { isAnalysisTechnique, type AnalysisTechnique } from '../../analysisTechniques';
import { FLOW_STORAGE_KEYS } from '../../flowConstants';
import { emitWorkspaceChanged } from '../../workspaceSyncBus';

/**
 * จัดเก็บข้อมูลอินพุตของผู้ใช้ในขั้นที่ 4 (FMEA S/O/D, Pick chart quadrant และเทคนิคหลักที่เลือก) แยกตาม flowId
 * เพื่อให้ข้อมูลคงอยู่เมื่อสลับแท็บ/ย้อนขั้น และพร้อมให้ขั้นที่ 5 อ่านรายการที่จัดลำดับความสำคัญได้.
 */

export interface FmeaScoreEntry {
  severity: number | null;
  occurrence: number | null;
  detection: number | null;
  processActivity?: string;
}

export type FmeaScoresMap = Record<string, FmeaScoreEntry>;

export type PickQuadrant = 'IMPLEMENT' | 'CHALLENGE' | 'POSSIBLE' | 'KILL';

export type PickAssignmentsMap = Record<string, PickQuadrant>;

const VALID_QUADRANTS = new Set<string>(['IMPLEMENT', 'CHALLENGE', 'POSSIBLE', 'KILL']);

function clampScale(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 10) {
    return null;
  }
  return value;
}

/**
 * แปลงความถี่รวมเป็นระดับ Occurrence (1–10) ตามสัดส่วนเทียบกับความถี่สูงสุด.
 * @param frequency ความถี่รวมของหมวด
 * @param maxFrequency ความถี่สูงสุดในทุกหมวด
 * @returns ค่าเริ่มต้น 1–10
 */
export function scaleFrequencyToOccurrence(frequency: number, maxFrequency: number): number {
  if (!Number.isFinite(frequency) || frequency <= 0 || !Number.isFinite(maxFrequency) || maxFrequency <= 0) {
    return 1;
  }
  return Math.max(1, Math.min(10, Math.round((frequency / maxFrequency) * 10)));
}

export function loadFmeaScores(flowId: string): FmeaScoresMap {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step4Fmea}${flowId}`);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: FmeaScoresMap = {};
  for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const record = entry as Record<string, unknown>;
      out[key] = {
        severity: clampScale(record.severity),
        occurrence: clampScale(record.occurrence),
        detection: clampScale(record.detection),
        processActivity: typeof record.processActivity === 'string' ? record.processActivity : '',
      };
    }
  }
  return out;
}

export function saveFmeaScores(flowId: string, scores: FmeaScoresMap): void {
  writeStorageJson(`${FLOW_STORAGE_KEYS.step4Fmea}${flowId}`, scores);
  emitWorkspaceChanged(flowId);
}

export function loadPickAssignments(flowId: string): PickAssignmentsMap {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step4Pick}${flowId}`);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: PickAssignmentsMap = {};
  for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof val === 'string' && VALID_QUADRANTS.has(val)) {
      out[key] = val as PickQuadrant;
    }
  }
  return out;
}

export function savePickAssignments(flowId: string, assignments: PickAssignmentsMap): void {
  writeStorageJson(`${FLOW_STORAGE_KEYS.step4Pick}${flowId}`, assignments);
  emitWorkspaceChanged(flowId);
}

export const DEFAULT_PARETO_THRESHOLD = 80;

export function loadParetoThreshold(flowId: string): number {
  const raw = readStorageString(`${FLOW_STORAGE_KEYS.step4ParetoThreshold}${flowId}`);
  if (!raw) return DEFAULT_PARETO_THRESHOLD;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : DEFAULT_PARETO_THRESHOLD;
}

export function saveParetoThreshold(flowId: string, threshold: number): void {
  const clamped = Math.max(1, Math.min(99, Math.round(threshold)));
  writeStorageString(`${FLOW_STORAGE_KEYS.step4ParetoThreshold}${flowId}`, String(clamped));
  emitWorkspaceChanged(flowId);
}

export interface HistogramBinSettings {
  binWidth: number | null;
  binMin: number | null;
  binMax: number | null;
}

function parseFiniteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function loadHistogramSettings(flowId: string): HistogramBinSettings {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step4Histogram}${flowId}`);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { binWidth: null, binMin: null, binMax: null };
  }
  const rec = parsed as Record<string, unknown>;
  const binWidth = parseFiniteOrNull(rec.binWidth);
  return {
    binWidth: binWidth !== null && binWidth > 0 ? binWidth : null,
    binMin: parseFiniteOrNull(rec.binMin),
    binMax: parseFiniteOrNull(rec.binMax),
  };
}

export function saveHistogramSettings(flowId: string, settings: HistogramBinSettings): void {
  writeStorageJson(`${FLOW_STORAGE_KEYS.step4Histogram}${flowId}`, settings);
  emitWorkspaceChanged(flowId);
}

export function loadPrimaryTechnique(flowId: string): AnalysisTechnique | null {
  const raw = readStorageString(`${FLOW_STORAGE_KEYS.step4PrimaryTech}${flowId}`);
  if (!raw || !isAnalysisTechnique(raw)) return null;
  return raw;
}

export function savePrimaryTechnique(flowId: string, technique: AnalysisTechnique | null): void {
  const key = `${FLOW_STORAGE_KEYS.step4PrimaryTech}${flowId}`;
  if (technique === null) {
    removeStorageKey(key);
  } else {
    writeStorageString(key, technique);
  }
  emitWorkspaceChanged(flowId);
}
