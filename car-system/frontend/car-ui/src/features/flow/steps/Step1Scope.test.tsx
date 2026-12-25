import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import type { Project } from '../../../api/types';
import { ToastProvider } from '../../../app/toast';
import { Step1Scope } from './Step1Scope';

const mockListProjects = vi.fn<() => Promise<Project[]>>();
const mockCreateFlow = vi.fn<(body: unknown) => Promise<FlowDetail>>();

vi.mock('../stepKit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../stepKit')>();
  return {
    ...actual,
    listProjects: () => mockListProjects(),
  };
});

vi.mock('../../../api/flowApi', () => ({
  createFlow: (body: unknown) => mockCreateFlow(body),
  saveScope: vi.fn(),
}));

const PROJECTS = [
  { code: 'PRJ-ALPHA', name: 'ระบบบริหารคลังสินค้า', active: true },
  { code: 'PRJ-BETA', name: 'แอปบริการลูกค้า', active: true },
  { code: 'PRJ-GAMMA', name: 'ระบบออกใบเสร็จ', active: true },
];

beforeEach(() => {
  window.localStorage.clear();
  mockListProjects.mockReset();
  mockCreateFlow.mockReset();
  mockListProjects.mockResolvedValue(PROJECTS);
});

describe('Step1Scope (Organization vs Project separation)', () => {
  it('Organization CAR: ล็อกระดับ, ไม่มีปุ่มวิธีกำหนดขอบเขต, ใช้ ProjectMultiSelect + Select All และล็อก Problem Collection', async () => {
    render(
      <ToastProvider>
        <Step1Scope flow={null} initialCategory="organization" onSaved={vi.fn()} />
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('locked-level-badge')).toBeDefined();
    });

    // ล็อกระดับเป็น Organization CAR และไม่มี radio เลือกระดับหรือวิธีกำหนดขอบเขต
    expect(screen.getByTestId('locked-level-badge').textContent).toBe('Organization CAR');
    expect(screen.queryByTestId('level-org')).toBeNull();
    expect(screen.queryByTestId('level-project')).toBeNull();
    expect(screen.queryByTestId('mode-PROJECTS')).toBeNull();
    expect(screen.queryByTestId('mode-DATE_RANGE')).toBeNull();

    // ProjectMultiSelect: เปิด dropdown และกด Select All
    fireEvent.click(screen.getByTestId('project-multiselect-trigger'));
    expect(screen.getByTestId('project-multiselect-panel')).toBeDefined();
    fireEvent.click(screen.getByTestId('project-select-all'));
    expect(screen.getByTestId('project-multiselect-trigger').textContent).toContain('เลือกแล้ว 3 โครงการ');

    // Problem Type ถูกล็อกเป็น Problem Collection เสมอ
    const singleCb = screen.getByTestId<HTMLInputElement>('problem-type-SINGLE_PROBLEM');
    const collCb = screen.getByTestId<HTMLInputElement>('problem-type-PROBLEM_COLLECTION');
    expect(singleCb.checked).toBe(false);
    expect(singleCb.disabled).toBe(true);
    expect(collCb.checked).toBe(true);
    expect(collCb.disabled).toBe(true);

    // Process มีครบ 5 ตัวเลือก
    const processSelect = screen.getByTestId<HTMLSelectElement>('process-select');
    const optionValues = Array.from(processSelect.options).map((o) => o.value);
    expect(optionValues).toEqual(['', 'WIP-SE', 'WIP-PM', 'WIP-MAS', 'WIP-PR', 'WIP-PPQA']);

    // Period: Date to ห้ามน้อยกว่า Date from
    fireEvent.change(screen.getByTestId('period-from'), { target: { value: '2026-06-15' } });
    fireEvent.change(screen.getByTestId('period-to'), { target: { value: '2026-06-01' } });
    expect(screen.getByText('Date to ต้องไม่ก่อน Date from')).toBeDefined();
    expect(screen.getByTestId<HTMLButtonElement>('step-next').disabled).toBe(true);
    fireEvent.change(screen.getByTestId('period-to'), { target: { value: '2026-06-30' } });
    expect(screen.getByTestId<HTMLButtonElement>('step-next').disabled).toBe(false);
  });

  it('Project CAR: ล็อกระดับเป็น Project CAR, เริ่มที่ Single Problem และสลับเป็น Problem Collection ได้แบบ mutually exclusive', async () => {
    render(
      <ToastProvider>
        <Step1Scope flow={null} initialCategory="project" onSaved={vi.fn()} />
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('locked-level-badge')).toBeDefined();
    });

    expect(screen.getByTestId('locked-level-badge').textContent).toBe('Project CAR');
    expect(screen.getByTestId('project-select')).toBeDefined();
    expect(screen.queryByTestId('project-multiselect')).toBeNull();

    const singleCb = screen.getByTestId<HTMLInputElement>('problem-type-SINGLE_PROBLEM');
    const collCb = screen.getByTestId<HTMLInputElement>('problem-type-PROBLEM_COLLECTION');
    expect(singleCb.checked).toBe(true);
    expect(singleCb.disabled).toBe(false);
    expect(collCb.checked).toBe(false);
    expect(collCb.disabled).toBe(false);

    // โหมด Single Problem: ซ่อน TechniqueSelector และแสดงช่องกรอกรายละเอียดปัญหาเดี่ยวแทน
    expect(screen.getByTestId('single-problem-section')).toBeDefined();
    expect(screen.queryByTestId('technique-selector')).toBeNull();
    expect(screen.getByTestId('step-next').textContent).toBe('ขั้นตอนต่อไป');

    // สลับไป Problem Collection → ซ่อนช่องปัญหาเดี่ยวและแสดง TechniqueSelector
    fireEvent.click(collCb);
    expect(collCb.checked).toBe(true);
    expect(singleCb.checked).toBe(false);
    expect(screen.queryByTestId('single-problem-section')).toBeNull();
    expect(screen.getByTestId('technique-selector')).toBeDefined();
  });

  it('Organization CAR: เลือกเฉพาะ Period โดยไม่เลือกโครงการ → ส่ง mode DATE_RANGE เพื่อดึงปัญหาทุกโครงการในช่วงวันที่นั้น', async () => {
    const onSaved = vi.fn();
    mockCreateFlow.mockResolvedValue({
      id: 'flow-period-1',
      code: 'CAR-2026-0099',
      title: 'CAR ไตรมาส 1',
      level: 'ORGANIZATION',
      scope: { level: 'ORGANIZATION', mode: 'DATE_RANGE', projectCodes: [], from: '2026-01-01', to: '2026-03-31' },
      technique: 'PARETO',
      alpha: 0.05,
      problems: [],
      columnOrder: [],
      groups: [],
      weights: {},
      selection: null,
      rootCause: null,
      causes: [],
      actions: [],
      actionsConfirmed: false,
      effectiveness: null,
      analysis: null,
      proposal: null,
      completedStep: 1,
      version: 1,
      createdBy: 'u-system',
      createdAt: '2026-03-31T00:00:00Z',
      updatedAt: '2026-03-31T00:00:00Z',
      canEdit: true,
      llmAvailable: false,
    });

    render(
      <ToastProvider>
        <Step1Scope flow={null} initialCategory="organization" onSaved={onSaved} />
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('flow-title')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('flow-title'), { target: { value: 'CAR ไตรมาส 1' } });
    fireEvent.change(screen.getByTestId('period-from'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByTestId('period-to'), { target: { value: '2026-03-31' } });
    fireEvent.change(screen.getByTestId('process-select'), { target: { value: 'WIP-SE' } });
    fireEvent.click(screen.getByTestId('technique-PARETO'));
    fireEvent.click(screen.getByTestId('step-next'));

    await waitFor(() => {
      expect(mockCreateFlow).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'ORGANIZATION',
          mode: 'DATE_RANGE',
          projectCodes: [],
          from: '2026-01-01',
          to: '2026-03-31',
        }),
      );
    });
    expect(onSaved).toHaveBeenCalled();
  });
});
