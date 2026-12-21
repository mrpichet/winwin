import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import { ToastProvider } from '../../../app/toast';
import { TechniqueSelector } from '../components/TechniqueSelector';
import { Step4Calculation } from './Step4Calculation';

function makeFlow(): FlowDetail {
  return {
    id: 'flow-org-1',
    code: 'FLOW-2026-0001',
    title: 'Org CAR Test',
    level: 'ORGANIZATION',
    scope: { level: 'ORGANIZATION', mode: 'PROJECTS', projectCodes: ['PRJ-A', 'PRJ-B'], from: null, to: null },
    technique: 'PARETO',
    alpha: 0.05,
    problems: [
      { id: 'P1', name: 'Req Gap', category: 'Requirement', projectCode: 'PRJ-A', description: null, frequency: 32, weight: 5 },
      { id: 'P2', name: 'Test Defect', category: 'Testing', projectCode: 'PRJ-B', description: null, frequency: 26, weight: 4 },
      { id: 'P3', name: 'Deploy Fail', category: 'Deployment', projectCode: 'PRJ-B', description: null, frequency: 9, weight: 3 },
    ],
    columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight'],
    groups: [
      { id: 'g1', name: 'Requirement', problemIds: ['P1'], origin: 'USER' },
      { id: 'g2', name: 'Testing', problemIds: ['P2'], origin: 'USER' },
      { id: 'g3', name: 'Deployment', problemIds: ['P3'], origin: 'USER' },
    ],
    weights: { g1: 5, g2: 4, g3: 3 },
    selection: null,
    rootCause: null,
    causes: [],
    actions: [],
    actionsConfirmed: false,
    effectiveness: null,
    completedStep: 4,
    version: 3,
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    analysis: {
      technique: 'PARETO',
      scores: [
        { groupId: 'g1', name: 'Requirement', frequency: 32, weight: 5, score: 160 },
        { groupId: 'g2', name: 'Testing', frequency: 26, weight: 4, score: 104 },
        { groupId: 'g3', name: 'Deployment', frequency: 9, weight: 3, score: 27 },
      ],
      pareto: {
        totalScore: 291,
        threshold: 80,
        message: null,
        points: [
          { groupId: 'g1', name: 'Requirement', frequency: 32, weight: 5, score: 160, percent: 54.98, cumulativePercent: 54.98, vitalFew: true },
          { groupId: 'g2', name: 'Testing', frequency: 26, weight: 4, score: 104, percent: 35.74, cumulativePercent: 90.72, vitalFew: true },
          { groupId: 'g3', name: 'Deployment', frequency: 9, weight: 3, score: 27, percent: 9.28, cumulativePercent: 100, vitalFew: false },
        ],
      },
      chiSquare: null,
      recommendedGroupId: 'g1',
      recommendationReason: 'แนะนำหมวด Requirement',
    },
    proposal: null,
    canEdit: true,
    llmAvailable: false,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('TechniqueSelector (Step 1)', () => {
  it('แสดงเทคนิคครบทั้ง 4 ตัวเลือกและรองรับการเลือกหลายรายการพร้อมข้อความผิดพลาด', () => {
    const onChange = vi.fn();
    render(
      <TechniqueSelector
        selected={['PARETO']}
        onChange={onChange}
        error="กรุณาเลือกเทคนิควิเคราะห์อย่างน้อย 1 เทคนิค"
      />,
    );

    expect(screen.getByTestId<HTMLInputElement>('technique-PICK_CHART').checked).toBe(false);
    expect(screen.getByTestId<HTMLInputElement>('technique-FMEA').checked).toBe(false);
    expect(screen.getByTestId<HTMLInputElement>('technique-HISTOGRAM').checked).toBe(false);
    expect(screen.getByTestId<HTMLInputElement>('technique-PARETO').checked).toBe(true);
    expect(screen.getByTestId('techniques-error').textContent).toContain('อย่างน้อย 1 เทคนิค');

    fireEvent.click(screen.getByTestId('technique-PICK_CHART'));
    expect(onChange).toHaveBeenCalledWith(['PARETO', 'PICK_CHART']);
  });
});

describe('Step4Calculation dynamic technique outputs', () => {
  it('แสดงเฉพาะผลลัพธ์ของเทคนิคที่เลือก และอัปเดตทันทีเมื่อเปลี่ยนรายการที่เลือก', () => {
    const flow = makeFlow();
    const { rerender } = render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['PICK_CHART', 'PARETO']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByTestId('technique-output-PICK_CHART')).toBeDefined();
    expect(screen.getByTestId('technique-output-PARETO')).toBeDefined();
    expect(screen.queryByTestId('technique-output-FMEA')).toBeNull();
    expect(screen.queryByTestId('technique-output-HISTOGRAM')).toBeNull();

    rerender(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['FMEA', 'HISTOGRAM']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByTestId('technique-output-FMEA')).toBeDefined();
    expect(screen.getByTestId('technique-output-HISTOGRAM')).toBeDefined();
    expect(screen.queryByTestId('technique-output-PICK_CHART')).toBeNull();
    expect(screen.queryByTestId('technique-output-PARETO')).toBeNull();
  });

  it('FMEA: คำนวณ Occurrence ตั้งต้นจากความถี่, คำนวณ RPN + Risk Badge แบบเรียลไทม์ และเรียงตาม RPN ได้', () => {
    const flow = makeFlow();
    render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['FMEA']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    // Pre-filled Occurrence: Requirement (32/32 -> 10)
    expect(screen.getByTestId<HTMLSelectElement>('fmea-o-g1').value).toBe('10');

    // Fill S=8, D=5 for g1 -> RPN = 8 * 10 * 5 = 400 (High)
    fireEvent.change(screen.getByTestId('fmea-s-g1'), { target: { value: '8' } });
    fireEvent.change(screen.getByTestId('fmea-d-g1'), { target: { value: '5' } });
    expect(screen.getByTestId('fmea-rpn-g1').textContent).toContain('400');
    expect(screen.getByTestId('fmea-risk-g1').textContent).toContain('High');

    // Summary cards updated
    expect(screen.getByTestId('fmea-top-risk').textContent).toContain('Requirement (RPN 400)');
    expect(screen.getByTestId('fmea-progress').textContent).toContain('1 / 3');
  });

  it('Pick chart: ย้ายหมวดจาก Unassigned ไปยัง Implement และคงค่าไว้เมื่อโหลดใหม่', () => {
    const flow = makeFlow();
    const { unmount } = render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['PICK_CHART']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    const unassigned = screen.getByTestId('pick-unassigned-tray');
    expect(within(unassigned).getByTestId('pick-chip-g1')).toBeDefined();

    fireEvent.change(screen.getByTestId('pick-select-g1'), { target: { value: 'IMPLEMENT' } });
    const implementBox = screen.getByTestId('pick-quadrant-implement');
    expect(within(implementBox).getByTestId('pick-chip-g1')).toBeDefined();

    unmount();

    // Remount: assignment persists from storage
    render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['PICK_CHART']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(within(screen.getByTestId('pick-quadrant-implement')).getByTestId('pick-chip-g1')).toBeDefined();
  });

  it('Histogram: เรียงตามความถี่มากไปน้อย แสดง Mean, สถิติสรุป, ร้อยละ และเน้นหมวดที่สูงกว่า Mean', () => {
    const flow = makeFlow();
    render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['HISTOGRAM']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    // Total = 32 + 26 + 9 = 67, Mean = 22.33 -> 22.3
    expect(screen.getByTestId('histogram-total').textContent).toContain('67');
    expect(screen.getByTestId('histogram-mean').textContent).toContain('22.3');
    expect(screen.getByTestId('histogram-top').textContent).toContain('Requirement (32)');
    expect(screen.getByTestId('histogram-mean-line')).toBeDefined();

    expect(screen.getByTestId('histogram-bar-g1').getAttribute('data-above-mean')).toBe('true');
    expect(screen.getByTestId('histogram-bar-g2').getAttribute('data-above-mean')).toBe('true');
    expect(screen.getByTestId('histogram-bar-g3').getAttribute('data-above-mean')).toBe('false');
    expect(screen.getByTestId('histogram-bar-g1').textContent).toContain('47.8%');
  });
});
