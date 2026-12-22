import { isAnalysisTechnique, type AnalysisTechnique } from '../../analysisTechniques';
import { emitWorkspaceChanged } from '../../workspaceSyncBus';

/**
 * จัดเก็บข้อมูลอินพุตของผู้ใช้ในขั้นที่ 4 (FMEA S/O/D, Pick chart quadrant และเทคนิคหลักที่เลือก) แยกตาม flowId
 * เพื่อให้ข้อมูลคงอยู่เมื่อสลับแท็บ/ย้อนขั้น และพร้อมให้ขั้นที่ 5 อ่านรายการที่จัดลำดับความสำคัญได้.
 */

export interface FmeaScoreEntry {
  severity: number | null;
  occurrence: number | null;
  detection: number | null;
}

export type FmeaScoresMap = Record<string, FmeaScoreEntry>;

export type PickQuadrant = 'IMPLEMENT' | 'CHALLENGE' | 'POSSIBLE' | 'KILL';

export type PickAssignmentsMap = Record<string, PickQuadrant>;

const FMEA_PREFIX = 'car-flow:step4:fmea:';
const PICK_PREFIX = 'car-flow:step4:pick:';
const PRIMARY_TECH_PREFIX = 'car-flow:step4:primary-tech:';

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
  try {
    const raw = window.localStorage.getItem(`${FMEA_PREFIX}${flowId}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: FmeaScoresMap = {};
    for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const record = entry as Record<string, unknown>;
        out[key] = {
          severity: clampScale(record.severity),
          occurrence: clampScale(record.occurrence),
          detection: clampScale(record.detection),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveFmeaScores(flowId: string, scores: FmeaScoresMap): void {
  try {
    window.localStorage.setItem(`${FMEA_PREFIX}${flowId}`, JSON.stringify(scores));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  emitWorkspaceChanged(flowId);
}

export function loadPickAssignments(flowId: string): PickAssignmentsMap {
  try {
    const raw = window.localStorage.getItem(`${PICK_PREFIX}${flowId}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: PickAssignmentsMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'string' && VALID_QUADRANTS.has(val)) {
        out[key] = val as PickQuadrant;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function savePickAssignments(flowId: string, assignments: PickAssignmentsMap): void {
  try {
    window.localStorage.setItem(`${PICK_PREFIX}${flowId}`, JSON.stringify(assignments));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  emitWorkspaceChanged(flowId);
}

export function loadPrimaryTechnique(flowId: string): AnalysisTechnique | null {
  try {
    const raw = window.localStorage.getItem(`${PRIMARY_TECH_PREFIX}${flowId}`);
    if (!raw || !isAnalysisTechnique(raw)) return null;
    return raw;
  } catch {
    return null;
  }
}

export function savePrimaryTechnique(flowId: string, technique: AnalysisTechnique | null): void {
  try {
    if (technique === null) {
      window.localStorage.removeItem(`${PRIMARY_TECH_PREFIX}${flowId}`);
    } else {
      window.localStorage.setItem(`${PRIMARY_TECH_PREFIX}${flowId}`, technique);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  emitWorkspaceChanged(flowId);
}
