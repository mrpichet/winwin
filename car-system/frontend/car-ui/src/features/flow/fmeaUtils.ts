import {
  EFFORT_MINUTES_PER_MANDAY,
  MEDIUM_RPN_THRESHOLD,
  RECOMMENDED_RPN_THRESHOLD,
} from './flowConstants';

export type RpnRiskLevel = 'high' | 'medium' | 'low';

export function calculateRpn(
  severity: number | null | undefined,
  occurrence: number | null | undefined,
  detection: number | null | undefined,
): number | null {
  if (
    severity === null ||
    severity === undefined ||
    occurrence === null ||
    occurrence === undefined ||
    detection === null ||
    detection === undefined
  ) {
    return null;
  }
  return severity * occurrence * detection;
}

export function rpnRiskClass(rpn: number): RpnRiskLevel {
  if (rpn >= RECOMMENDED_RPN_THRESHOLD) return 'high';
  if (rpn >= MEDIUM_RPN_THRESHOLD) return 'medium';
  return 'low';
}

export function classifyRpnRisk(rpn: number): { level: RpnRiskLevel; label: string } {
  const level = rpnRiskClass(rpn);
  if (level === 'high') return { level, label: 'ความเสี่ยงสูง (High)' };
  if (level === 'medium') return { level, label: 'ความเสี่ยงปานกลาง (Medium)' };
  return { level, label: 'ความเสี่ยงต่ำ (Low)' };
}

/**
 * สร้างรหัส Action Proposal ถัดไป (AP#01, AP#02, ...) จากรายการที่มีอยู่.
 */
export function nextActionProposalId(existingLists: readonly (readonly string[] | undefined)[]): string {
  let max = 0;
  for (const list of existingLists) {
    for (const ap of list ?? []) {
      const m = /^AP#(\d+)$/i.exec(ap.trim());
      if (m) {
        const num = Number(m[1]);
        if (num > max) max = num;
      }
    }
  }
  return `AP#${String(max + 1).padStart(2, '0')}`;
}

/**
 * คำนวณ CAR Effort (Man-days) = (จำนวนผู้เข้าประชุม × ระยะเวลาเป็นนาที) / 480.
 */
export function calculateEffortManDays(attendeesCount: string, durationMinutes: string): string | null {
  const attendees = Number(attendeesCount);
  const minutes = Number(durationMinutes);
  if (!Number.isFinite(attendees) || !Number.isFinite(minutes) || attendees <= 0 || minutes <= 0) {
    return null;
  }
  return ((attendees * minutes) / EFFORT_MINUTES_PER_MANDAY).toFixed(3);
}
