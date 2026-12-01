import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FmeaItem, FmeaResult, FmeaRow } from '../api/types';
import { FmeaTable } from './FmeaTable';

/**
 * สร้างแถว FMEA สำหรับทดสอบ.
 * @param id id
 * @param s severity
 * @param o occurrence
 * @param d detection
 * @param flags ธงจาก backend
 * @returns แถว
 */
function row(id: string, s: number, o: number, d: number, flags: Partial<FmeaRow> = {}): FmeaRow {
  // Step 1: ข้อมูลรายการ
  const item: FmeaItem = {
    id,
    failureMode: `mode-${id}`,
    effect: 'ผลกระทบ',
    cause: 'สาเหตุ',
    severity: s,
    severityRationale: 'เหตุผล S',
    occurrence: o,
    occurrenceRationale: 'เหตุผล O',
    detection: d,
    detectionRationale: '',
  };
  return { item, rpn: s * o * d, highRpn: false, highSeverity: false, highSeverityLowRpn: false, missingRationale: false, ...flags };
}

describe('FmeaTable', () => {
  it('เรียงตาม RPN และแสดงธงที่ backend คำนวณ', () => {
    // Step 1: ผลจาก backend
    const result: FmeaResult = {
      highSeverityLevel: 9,
      rpnThreshold: 100,
      rows: [
        row('low', 9, 2, 2, { highSeverity: true, highSeverityLowRpn: true, missingRationale: true }),
        row('high', 6, 5, 5, { highRpn: true }),
      ],
    };
    const { container } = render(<FmeaTable result={result} />);
    // Step 2: แถวแรกต้องเป็น RPN สูงสุด (150)
    const firstRow = container.querySelector('tbody tr');
    expect(firstRow?.getAttribute('data-testid')).toBe('fmea-row-high');
    expect(screen.getByText('150')).toBeTruthy();
    expect(screen.getByText('RPN สูง')).toBeTruthy();
    // Step 3: Severity สูงแม้ RPN ต่ำ และขาดเหตุผล
    expect(screen.getByText(/Severity สูงแม้ RPN ต่ำ/)).toBeTruthy();
    expect(screen.getByText('ขาดเหตุผลประกอบคะแนน')).toBeTruthy();
    expect(screen.getByTestId('fmea-row-low').className).toBe('row-danger');
    expect(screen.getByText(/เกณฑ์ RPN ≥ 100/)).toBeTruthy();
  });

  it('ไม่มีรายการแสดงข้อความว่าง', () => {
    // Step 1: ว่าง
    render(<FmeaTable result={{ rows: [], highSeverityLevel: 9, rpnThreshold: 100 }} />);
    expect(screen.getByText('ยังไม่มีรายการ FMEA')).toBeTruthy();
  });
});
