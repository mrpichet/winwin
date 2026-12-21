import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import type { Project } from '../../../api/types';
import { ToastProvider } from '../../../app/toast';
import { Step1Scope } from './Step1Scope';

const mockListProjects = vi.fn<() => Promise<Project[]>>();
const mockCreateFlow = vi.fn<() => Promise<FlowDetail>>();

vi.mock('../stepKit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../stepKit')>();
  return {
    ...actual,
    listProjects: () => mockListProjects(),
  };
});

vi.mock('../../../api/flowApi', () => ({
  createFlow: () => mockCreateFlow(),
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
    expect(screen.getByTestId('problem-type-org-hint').textContent).toContain('Problem Collection');

    // Process มีครบ 5 ตัวเลือก
    const processSelect = screen.getByTestId<HTMLSelectElement>('process-select');
    const optionValues = Array.from(processSelect.options).map((o) => o.value);
    expect(optionValues).toEqual(['', 'WIP-SE', 'WIP-PM', 'WIP-MAS', 'WIP-PR', 'WIP-PPQA']);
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

    // สลับไป Problem Collection → Single Problem ถูกยกเลิกอัตโนมัติ
    fireEvent.click(collCb);
    expect(collCb.checked).toBe(true);
    expect(singleCb.checked).toBe(false);
  });
});
