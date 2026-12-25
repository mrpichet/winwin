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
  it('ซ่อน checkbox ของ FMEA (แสดงเป็นป้ายอัตโนมัติ) และให้เลือก PICK chart / Histogram / Pareto เพิ่มเติมได้โดยบังคับ FMEA อยู่ลำดับแรกเสมอ', () => {
    const onChange = vi.fn();
    render(
      <TechniqueSelector
        selected={['PARETO']}
        onChange={onChange}
        error="กรุณาเลือกเทคนิควิเคราะห์อย่างน้อย 1 เทคนิค"
      />,
    );

    expect(screen.queryByTestId('technique-FMEA')).toBeNull();
    expect(screen.getByTestId('technique-mandatory-fmea').textContent).toContain('FMEA (ระบบเลือกให้อัตโนมัติ)');
    expect(screen.getByTestId<HTMLInputElement>('technique-PICK_CHART').checked).toBe(false);
    expect(screen.getByTestId<HTMLInputElement>('technique-HISTOGRAM').checked).toBe(false);
    expect(screen.getByTestId<HTMLInputElement>('technique-PARETO').checked).toBe(true);
    expect(screen.getByTestId('techniques-error').textContent).toContain('อย่างน้อย 1 เทคนิค');

    fireEvent.click(screen.getByTestId('technique-PICK_CHART'));
    expect(onChange).toHaveBeenCalledWith(['FMEA', 'PARETO', 'PICK_CHART']);
  });
});

describe('Step4Calculation dynamic technique outputs', () => {
  it('แสดง FMEA เป็นลำดับแรกเสมอแม้ flow เดิมไม่ได้เลือกไว้ และแสดงเทคนิคเสริมตามที่เลือกแบบไดนามิก', () => {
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

    const outputs = screen.getByTestId('technique-outputs');
    const renderedIds = Array.from(outputs.children).map((el) => el.getAttribute('data-testid'));
    expect(renderedIds).toEqual([
      'technique-selectable-FMEA',
      'technique-selectable-PICK_CHART',
      'technique-selectable-PARETO',
    ]);
    expect(screen.getByTestId('technique-output-FMEA')).toBeDefined();
    expect(screen.getByTestId('technique-output-PICK_CHART')).toBeDefined();
    expect(screen.getByTestId('technique-output-PARETO')).toBeDefined();
    expect(screen.queryByTestId('technique-output-HISTOGRAM')).toBeNull();

    rerender(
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

    const updatedIds = Array.from(screen.getByTestId('technique-outputs').children).map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(updatedIds).toEqual(['technique-selectable-FMEA', 'technique-selectable-HISTOGRAM']);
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

    // Fill S=8, E=5 for g1 -> RPN = 8 * 10 * 5 = 400 (Medium: 301–700)
    fireEvent.change(screen.getByTestId('fmea-s-g1'), { target: { value: '8' } });
    fireEvent.change(screen.getByTestId('fmea-d-g1'), { target: { value: '5' } });
    expect(screen.getByTestId('fmea-rpn-g1').textContent).toContain('400');
    expect(screen.getByTestId('fmea-risk-g1').textContent).toContain('Medium');

    // Fill S=9, E=8 for g1 -> RPN = 9 * 10 * 8 = 720 (High: 701–1000)
    fireEvent.change(screen.getByTestId('fmea-s-g1'), { target: { value: '9' } });
    fireEvent.change(screen.getByTestId('fmea-d-g1'), { target: { value: '8' } });
    expect(screen.getByTestId('fmea-rpn-g1').textContent).toContain('720');
    expect(screen.getByTestId('fmea-risk-g1').textContent).toContain('High');

    // Summary cards updated
    expect(screen.getByTestId('fmea-top-risk').textContent).toContain('Requirement (RPN 720)');
    expect(screen.getByTestId('fmea-progress').textContent).toContain('1 / 3');
  });

  it('Pareto: ปรับเกณฑ์สัดส่วน XX/XX แบบไดนามิก (เช่น 80/20 -> 50/50) และคำนวณ Vital Few ใหม่พร้อมบันทึกค่า', () => {
    const flow = makeFlow();
    const { unmount } = render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['PARETO']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    // Default 80/20: g1 (60.61%) and g2 (90.91%) are vital few
    expect(screen.getByTestId('pareto-ratio-display').textContent).toBe('80/20');
    expect(screen.getByTestId('pareto-bar-g1').getAttribute('data-vital')).toBe('true');
    expect(screen.getByTestId('pareto-bar-g2').getAttribute('data-vital')).toBe('true');

    // Change threshold to 50 -> 50/50: only g1 (60.61% >= 50%) is vital few, g2 becomes trivial many
    fireEvent.change(screen.getByTestId('pareto-threshold-input'), { target: { value: '50' } });
    expect(screen.getByTestId('pareto-ratio-display').textContent).toBe('50/50');
    expect(screen.getByTestId('pareto-bar-g1').getAttribute('data-vital')).toBe('true');
    expect(screen.getByTestId('pareto-bar-g2').getAttribute('data-vital')).toBe('false');

    // Reload -> persists 50/50
    unmount();
    render(
      <ToastProvider>
        <Step4Calculation
          flow={flow}
          selectedTechniques={['PARETO']}
          onSaved={vi.fn()}
          onNext={vi.fn()}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(screen.getByTestId('pareto-ratio-display').textContent).toBe('50/50');

    // Direct editable Score input (g2 freq = 26 -> 160 / 26 = 6.154) -> updates Weight and live-recalculates Pareto chart
    fireEvent.change(screen.getByTestId('score-g2'), { target: { value: '160' } });
    expect(screen.getByTestId<HTMLInputElement>('weight-g2').value).toBe('6.154');
    expect(screen.getByTestId('pareto-result')).toBeDefined();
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

  it('Histogram: แสดงการกระจายของ metric value พร้อมเส้นโค้ง Normal, ปรับ Bin Width/Min/Max ทศนิยมได้, คงค่าไว้เมื่อโหลดใหม่ และรองรับ edge cases', () => {
    const flow = makeFlow();
    flow.problems = [
      { id: 'P1', name: 'Req Gap', category: 'Requirement', projectCode: 'PRJ-A', description: null, frequency: 32, weight: 5, metricValue: 0.25 },
      { id: 'P2', name: 'Test Defect', category: 'Testing', projectCode: 'PRJ-B', description: null, frequency: 26, weight: 4, metricValue: 0.5 },
      { id: 'P3', name: 'Deploy Fail', category: 'Deployment', projectCode: 'PRJ-B', description: null, frequency: 9, weight: 3, metricValue: 1.0 },
      { id: 'P4', name: 'Config Err', category: 'Deployment', projectCode: 'PRJ-B', description: null, frequency: 5, weight: 2, metricValue: 1.25 },
      { id: 'P5', name: 'Blank Metric', category: 'Testing', projectCode: 'PRJ-B', description: null, frequency: 2, weight: 1, metricValue: null },
    ];

    const { unmount } = render(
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

    // 4 valid metric values (P5 null skipped), mean = (0.25 + 0.5 + 1.0 + 1.25) / 4 = 0.75
    expect(screen.getByTestId('histogram-n').textContent).toContain('4');
    expect(screen.getByTestId('histogram-mean').textContent).toContain('0.75');
    expect(screen.getByTestId('histogram-sd').textContent).toContain('0.456');
    expect(screen.getByTestId('histogram-normal-curve')).toBeDefined();
    expect(screen.getByTestId('histogram-legend').textContent).toContain('จำนวน Problem ต่อช่วง');
    expect(screen.getByTestId('histogram-legend').textContent).toContain('เส้นโค้งการแจกแจงปกติ');

    // ปรับ Bin Width = 0.5, Min = 0, Max = 1.5 -> 3 bins: [0, 0.5): 1 (0.25), [0.5, 1): 1 (0.5), [1, 1.5]: 2 (1.0, 1.25)
    fireEvent.change(screen.getByTestId('histogram-bin-width'), { target: { value: '0.5' } });
    fireEvent.change(screen.getByTestId('histogram-bin-min'), { target: { value: '0' } });
    fireEvent.change(screen.getByTestId('histogram-bin-max'), { target: { value: '1.5' } });
    expect(screen.getByTestId('histogram-bar-0').getAttribute('data-range')).toBe('0–0.5');
    expect(screen.getByTestId('histogram-bar-0').getAttribute('data-count')).toBe('1');
    expect(screen.getByTestId('histogram-bar-1').getAttribute('data-range')).toBe('0.5–1');
    expect(screen.getByTestId('histogram-bar-1').getAttribute('data-count')).toBe('1');
    expect(screen.getByTestId('histogram-bar-2').getAttribute('data-range')).toBe('1–1.5');
    expect(screen.getByTestId('histogram-bar-2').getAttribute('data-count')).toBe('2');

    // Hover บนแท่ง bin แสดง tooltip ที่มี Problem Name, Category, Metric Value (3 ทศนิยม), Project, Description
    fireEvent.mouseEnter(screen.getByTestId('histogram-bar-0'));
    const tooltip = screen.getByTestId('histogram-bin-tooltip');
    expect(tooltip.textContent).toContain('Req Gap');
    expect(tooltip.textContent).toContain('Requirement');
    expect(tooltip.textContent).toContain('0.250');
    expect(tooltip.textContent).toContain('PRJ-A');
    expect(tooltip.textContent).toContain('Description:');

    // Remount -> custom bin settings persist
    unmount();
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
    expect(screen.getByTestId<HTMLInputElement>('histogram-bin-width').value).toBe('0.5');
    expect(screen.getByTestId<HTMLInputElement>('histogram-bin-min').value).toBe('0');
    expect(screen.getByTestId<HTMLInputElement>('histogram-bin-max').value).toBe('1.5');

    // Reset to Auto
    fireEvent.click(screen.getByTestId('histogram-reset'));
    expect(screen.getByTestId<HTMLInputElement>('histogram-bin-width').value).toBe('');
  });
});
