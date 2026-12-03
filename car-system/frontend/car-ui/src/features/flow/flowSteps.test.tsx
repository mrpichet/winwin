import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ChiSquareResult, ParetoAnalysis, ProblemGroup } from '../../api/flowTypes';
import { ChiSquareChart } from '../../components/charts/ChiSquareChart';
import { EffectivenessChart } from '../../components/charts/EffectivenessChart';
import { ScoreParetoChart } from '../../components/charts/ScoreParetoChart';
import { assignProblems, groupFrequency } from './steps/Step3Grouping';
import { blankItem, editItem } from './steps/Step6RootCause';

describe('Step 3: assignProblems / groupFrequency', () => {
  const groups: ProblemGroup[] = [
    { id: 'g1', name: 'A', problemIds: ['P1', 'P2'], origin: 'SYSTEM' },
    { id: 'g2', name: 'B', problemIds: ['P3'], origin: 'SYSTEM' },
  ];

  it('ย้ายปัญหาแล้วกลุ่มที่แก้กลายเป็น USER; กลุ่มที่ว่างหลังย้ายถูกตัดออก', () => {
    // Step 1: ย้าย P3 ไป g1 → g2 ว่างและถูกตัด
    const moved = assignProblems(groups, ['P3'], 'g1');
    expect(moved).toEqual([{ id: 'g1', name: 'A', problemIds: ['P1', 'P2', 'P3'], origin: 'USER' }]);
    // Step 2: นำออก (target null) → เก็บกลุ่มว่างไว้
    const removed = assignProblems(groups, ['P3'], null);
    expect(removed[1]).toEqual({ id: 'g2', name: 'B', problemIds: [], origin: 'USER' });
    expect(removed[0]).toBe(groups[0]);
  });

  it('ความถี่ของหมวด = ผลรวมความถี่ของปัญหาในกลุ่ม', () => {
    const ps = [
      { id: 'P1', name: '', category: '', projectCode: '', description: null, frequency: 4, weight: 1 },
      { id: 'P2', name: '', category: '', projectCode: '', description: null, frequency: 6, weight: 1 },
    ];
    expect(groupFrequency(groups[0] as ProblemGroup, ps)).toBe(10);
  });
});

describe('Step 6: editItem', () => {
  it('แก้รายการของระบบ → USER_EDITED และคำนวณ RPN ใหม่; รายการที่ผู้ใช้เพิ่มยังเป็น USER_ADDED', () => {
    // Step 1: รายการ FMEA ของระบบ
    const sys = { ...blankItem('FMEA', 'rc-1', 1), source: 'SYSTEM_RULE' as const };
    const edited = editItem(sys, { severity: 8 });
    expect(edited.source).toBe('USER_EDITED');
    expect(edited.rpn).toBe(8 * 5 * 5);
    // Step 2: รายการที่ผู้ใช้เพิ่ม
    expect(editItem(blankItem('FISHBONE', 'u1', 1), { cause: 'x' }).source).toBe('USER_ADDED');
  });
});

describe('กราฟของ CAR Flow', () => {
  it('Pareto: เน้น vital few และมีเส้นเกณฑ์ 80%', () => {
    // Step 1: ข้อมูล 3 หมวด
    const pareto: ParetoAnalysis = {
      totalScore: 100,
      threshold: 80,
      message: null,
      points: [
        { groupId: 'a', name: 'A', frequency: 10, weight: 7, score: 70, percent: 70, cumulativePercent: 70, vitalFew: true },
        { groupId: 'b', name: 'B', frequency: 5, weight: 4, score: 20, percent: 20, cumulativePercent: 90, vitalFew: true },
        { groupId: 'c', name: 'C', frequency: 10, weight: 1, score: 10, percent: 10, cumulativePercent: 100, vitalFew: false },
      ],
    };
    const { container, getByTestId } = render(<ScoreParetoChart pareto={pareto} />);
    expect(getByTestId('pareto-bar-a').getAttribute('data-vital')).toBe('true');
    expect(getByTestId('pareto-bar-c').querySelector('.series-muted')).not.toBeNull();
    expect(container.querySelector('.chart-threshold')).not.toBeNull();
    expect(container.querySelector('polyline')?.getAttribute('points')?.split(' ')).toHaveLength(3);
  });

  it('Chi-square: เน้นหมวดที่ |r| เกินค่าวิกฤตด้วยสีและเครื่องหมาย *', () => {
    const result: ChiSquareResult = {
      alpha: 0.05,
      chiSquare: 12,
      degreesOfFreedom: 1,
      pValue: 0.0005,
      criticalResidual: 1.96,
      rejectH0: true,
      testable: true,
      conclusion: 'ปฏิเสธ H0',
      warnings: [],
      rows: [
        { groupId: 'a', name: 'A', observed: 20, expected: 10, residual: 3.16, significant: true },
        { groupId: 'b', name: 'B', observed: 0, expected: 10, residual: -3.16, significant: true },
        { groupId: 'c', name: 'C', observed: 10, expected: 10, residual: 0, significant: false },
      ],
    };
    const { getByTestId } = render(<ChiSquareChart result={result} />);
    expect(getByTestId('chi-bar-a').querySelector('.series-alert')).not.toBeNull();
    expect(getByTestId('chi-bar-a').textContent).toContain('*');
    expect(getByTestId('chi-bar-c').querySelector('.series-1')).not.toBeNull();
    expect(getByTestId('chi-bar-c').querySelector('.chart-expected')).not.toBeNull();
  });

  it('ก่อน/หลัง: แสดงค่าและผลเป็นข้อความทุกตัวชี้วัด', () => {
    const { getByTestId } = render(
      <EffectivenessChart
        measures={[
          { id: 'm1', metric: 'Defect', before: 10, after: 2, lowerIsBetter: true, improved: true, changePercent: 80 },
          { id: 'm2', metric: 'ความพึงพอใจ', before: 4, after: 3, lowerIsBetter: false, improved: false, changePercent: -25 },
        ]}
      />,
    );
    expect(getByTestId('eff-row-m1').textContent).toContain('ดีขึ้น');
    expect(getByTestId('eff-row-m2').textContent).toContain('ไม่ดีขึ้น');
  });
});
