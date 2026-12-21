import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import { ToastProvider } from '../../../app/toast';
import { Step4Calculation } from './Step4Calculation';
import { Step5Selection } from './Step5Selection';
import { Step6RootCause } from './Step6RootCause';

function makeFlow(): FlowDetail {
  return {
    id: 'flow-8step',
    code: 'FLOW-2026-0008',
    title: '8-Step Workflow Test',
    level: 'ORGANIZATION',
    scope: { level: 'ORGANIZATION', mode: 'PROJECTS', projectCodes: ['PRJ-A', 'PRJ-B'], from: null, to: null },
    technique: 'PARETO',
    alpha: 0.05,
    problems: [
      { id: 'P1', name: 'Req Gap', category: 'Requirement', projectCode: 'PRJ-A', description: null, frequency: 32, weight: 5 },
      { id: 'P2', name: 'Test Bug', category: 'Testing', projectCode: 'PRJ-B', description: null, frequency: 20, weight: 4 },
      { id: 'P3', name: 'Deploy Issue', category: 'Deployment', projectCode: 'PRJ-B', description: null, frequency: 8, weight: 3 },
    ],
    columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight'],
    groups: [
      { id: 'g1', name: 'Requirement', problemIds: ['P1'], origin: 'USER' },
      { id: 'g2', name: 'Testing', problemIds: ['P2'], origin: 'USER' },
      { id: 'g3', name: 'Deployment', problemIds: ['P3'], origin: 'USER' },
    ],
    weights: { g1: 5, g2: 4, g3: 3 },
    selection: { groupIds: ['g1', 'g2', 'g3'], recommendedGroupId: 'g1', followsResult: false, reason: 'แก้ทั้งหมด' },
    rootCause: null,
    causes: [],
    actions: [],
    actionsConfirmed: false,
    effectiveness: null,
    completedStep: 5,
    version: 4,
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    analysis: {
      technique: 'PARETO',
      scores: [
        { groupId: 'g1', name: 'Requirement', frequency: 32, weight: 5, score: 160 },
        { groupId: 'g2', name: 'Testing', frequency: 20, weight: 4, score: 80 },
        { groupId: 'g3', name: 'Deployment', frequency: 8, weight: 3, score: 24 },
      ],
      pareto: {
        totalScore: 264,
        threshold: 80,
        message: null,
        points: [
          { groupId: 'g1', name: 'Requirement', frequency: 32, weight: 5, score: 160, percent: 60.61, cumulativePercent: 60.61, vitalFew: true },
          { groupId: 'g2', name: 'Testing', frequency: 20, weight: 4, score: 80, percent: 30.3, cumulativePercent: 90.91, vitalFew: true },
          { groupId: 'g3', name: 'Deployment', frequency: 8, weight: 3, score: 24, percent: 9.09, cumulativePercent: 100, vitalFew: false },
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

describe('Step 4, 5, 6 workflow upgrades (8-step flow)', () => {
  it('Step 4: ปุ่มคำนวณอยู่มุมขวาบนข้างเปลี่ยนเทคนิค และบังคับเลือกผลลัพธ์ 1 เทคนิคก่อนไปขั้นที่ 5', () => {
    const onNext = vi.fn();
    render(
      <ToastProvider>
        <Step4Calculation
          flow={makeFlow()}
          selectedTechniques={['PICK_CHART', 'PARETO']}
          onEditTechniques={vi.fn()}
          onSaved={vi.fn()}
          onNext={onNext}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    const topActions = screen.getByTestId('step4-top-actions');
    expect(topActions.contains(screen.getByTestId('change-techniques'))).toBe(true);
    expect(topActions.contains(screen.getByTestId('step4-calculate'))).toBe(true);

    // กดไปขั้นถัดไปโดยยังไม่เลือกเทคนิคหลัก → ต้องบล็อกและขึ้น error
    fireEvent.click(screen.getByTestId('step-next'));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByTestId('primary-technique-error')).toBeDefined();

    // เลือก Pareto เป็นผลลัพธ์หลัก → ผ่านและไปขั้นที่ 5 ได้
    fireEvent.click(screen.getByTestId('choose-primary-PARETO'));
    expect(screen.getByTestId('technique-selectable-PARETO').getAttribute('data-selected')).toBe('true');
    fireEvent.click(screen.getByTestId('step-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('Step 5: ไม่มีปุ่มขึ้น/ลง, รองรับ Drag & Drop และมีปุ่มถังขยะสีแดงสำหรับลบและจัดลำดับใหม่', () => {
    render(
      <ToastProvider>
        <Step5Selection flow={makeFlow()} primaryTechnique="PARETO" onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
      </ToastProvider>,
    );

    expect(screen.queryByRole('button', { name: /ขึ้น/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /ลง/ })).toBeNull();
    expect(screen.getByTestId('priority-rank-g1').textContent).toBe('1');
    expect(screen.getByTestId('priority-rank-g2').textContent).toBe('2');

    // ลบ g1 ออกจากลำดับ → g2 เลื่อนขึ้นเป็นลำดับ 1 ทันที
    fireEvent.click(screen.getByTestId('remove-priority-g1'));
    expect(screen.queryByTestId('priority-row-g1')).toBeNull();
    expect(screen.getByTestId('priority-rank-g2').textContent).toBe('1');
  });

  it('Step 6: แสดง Checkbox Cards, ไม่มีแท็บสลับ, แสดงการ์ดผลลัพธ์ทุกวิธีที่เลือกพร้อมกัน และมีปุ่มให้ระบบสร้างทั้งหมด', () => {
    render(
      <ToastProvider>
        <Step6RootCause flow={makeFlow()} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
      </ToastProvider>,
    );

    const fishbone = screen.getByTestId<HTMLInputElement>('rc-method-FISHBONE');
    const fiveWhys = screen.getByTestId<HTMLInputElement>('rc-method-FIVE_WHYS');
    const fmea = screen.getByTestId<HTMLInputElement>('rc-method-FMEA');
    expect(fishbone.checked).toBe(true);
    expect(fiveWhys.checked).toBe(false);
    expect(screen.queryByTestId('rc-method-tabs')).toBeNull();
    expect(screen.getByTestId('rc-output-FISHBONE')).toBeDefined();
    expect(screen.queryByTestId('rc-output-FIVE_WHYS')).toBeNull();

    // เลือกเพิ่ม 5 Whys และ FMEA → แสดงการ์ดผลลัพธ์ทั้ง 3 วิธีพร้อมกันแบบ Stacked
    fireEvent.click(fiveWhys);
    fireEvent.click(fmea);
    expect(screen.queryByTestId('rc-method-tabs')).toBeNull();
    expect(screen.getByTestId('rc-output-FISHBONE')).toBeDefined();
    expect(screen.getByTestId('rc-output-FIVE_WHYS')).toBeDefined();
    expect(screen.getByTestId('rc-output-FMEA')).toBeDefined();

    // เพิ่มรายการใน Fishbone แล้วซ่อน 5 Whys → ข้อมูลใน Fishbone ยังอยู่ครบ
    fireEvent.click(screen.getByTestId('rc-add-FISHBONE'));
    expect(screen.getByTestId('rc-item-FISHBONE-0')).toBeDefined();
    fireEvent.click(fiveWhys);
    expect(screen.queryByTestId('rc-output-FIVE_WHYS')).toBeNull();
    expect(screen.getByTestId('rc-item-FISHBONE-0')).toBeDefined();

    // ยกเลิกทั้งหมด → ปุ่ม "ให้ระบบสร้างทั้งหมด" ถูกปิดใช้งาน
    fireEvent.click(fishbone);
    fireEvent.click(fmea);
    expect(screen.getByTestId<HTMLButtonElement>('rc-generate-all').disabled).toBe(true);
    expect(screen.getByTestId('rc-no-methods')).toBeDefined();
  });
});
