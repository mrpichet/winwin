import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import { ToastProvider } from '../../../app/toast';
import { Step3Grouping } from './Step3Grouping';

function makeFlow(): FlowDetail {
  return {
    id: 'flow-3',
    code: 'FLOW-2026-0002',
    title: 'Grouping Test',
    level: 'ORGANIZATION',
    scope: { level: 'ORGANIZATION', mode: 'PROJECTS', projectCodes: ['PRJ-A', 'PRJ-B'], from: null, to: null },
    technique: 'PARETO',
    alpha: 0.05,
    problems: [
      { id: 'P1', name: 'Requirement ไม่ชัดเจน', category: 'Requirement', projectCode: 'PRJ-A', description: null, frequency: 12, weight: 5 },
      { id: 'P2', name: 'Defect หลุดไป UAT', category: 'Testing', projectCode: 'PRJ-B', description: null, frequency: 8, weight: 4 },
    ],
    columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight'],
    groups: [
      { id: 'g1', name: 'Requirement', problemIds: ['P1'], origin: 'SYSTEM' },
      { id: 'g2', name: 'Testing', problemIds: ['P2'], origin: 'SYSTEM' },
    ],
    weights: {},
    selection: null,
    rootCause: null,
    causes: [],
    actions: [],
    actionsConfirmed: false,
    effectiveness: null,
    completedStep: 2,
    version: 2,
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    analysis: null,
    proposal: null,
    canEdit: true,
    llmAvailable: false,
  };
}

describe('Step3Grouping redesigned UI', () => {
  it('แสดง Toolbar สรุปสถานะ, แบนเนอร์สีเขียวเมื่อจัดกลุ่มครบ, และย้ายปัญหาออก/เข้าได้', () => {
    render(
      <ToastProvider>
        <Step3Grouping flow={makeFlow()} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
      </ToastProvider>,
    );

    expect(screen.getByTestId('metric-total-problems').textContent).toContain('2');
    expect(screen.getByTestId('metric-total-groups').textContent).toContain('2');
    expect(screen.getByTestId('metric-unassigned').textContent).toContain('0');
    expect(screen.getByTestId('unassigned').textContent).toContain('จัดกลุ่มครบทุกปัญหาแล้ว');

    // นำ P1 ออกจากกลุ่มด้วยปุ่ม × → Unassigned tray แสดง chip ของ P1
    fireEvent.click(screen.getByTestId('remove-item-P1'));
    expect(screen.getByTestId('metric-unassigned').textContent).toContain('1');
    expect(screen.getByTestId('unassigned-chip-P1')).toBeDefined();

    // ย้าย P1 กลับเข้ากลุ่ม Testing ด้วย dropdown
    fireEvent.change(screen.getByTestId('assign-P1'), { target: { value: 'g2' } });
    expect(screen.getByTestId('metric-unassigned').textContent).toContain('0');
    expect(screen.getByTestId('unassigned').textContent).toContain('จัดกลุ่มครบทุกปัญหาแล้ว');

    // กด "+ สร้างหมวดใหม่" เพิ่มการ์ดกลุ่มใหม่
    fireEvent.click(screen.getByTestId('add-group'));
    expect(screen.getByTestId('metric-total-groups').textContent).toContain('2');
  });

  it('จัดกลุ่มอัตโนมัติตาม Category ที่เหมือนกัน (ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่าง) โดยไม่ทับกลุ่มเดิมที่จัดไว้แล้ว', () => {
    const base = makeFlow();
    const flowWithCategories: FlowDetail = {
      ...base,
      problems: [
        { id: 'P1', name: 'A', category: 'Method', projectCode: 'PRJ-A', description: null, frequency: 5, weight: 3 },
        { id: 'P2', name: 'B', category: ' method ', projectCode: 'PRJ-A', description: null, frequency: 4, weight: 3 },
        { id: 'P3', name: 'C', category: 'Tooling', projectCode: 'PRJ-B', description: null, frequency: 2, weight: 2 },
        { id: 'P4', name: 'D', category: '', projectCode: 'PRJ-B', description: null, frequency: 1, weight: 2 },
      ],
      groups: [],
    };

    render(
      <ToastProvider>
        <Step3Grouping flow={flowWithCategories} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
      </ToastProvider>,
    );

    // P1 + P2 รวมเป็น 1 กลุ่ม (Method), P3 เป็น 1 กลุ่ม (Tooling), P4 ไม่มี Category อยู่ใน Unassigned
    expect(screen.getByTestId('metric-total-problems').textContent).toContain('4');
    expect(screen.getByTestId('metric-total-groups').textContent).toContain('2');
    expect(screen.getByTestId('metric-unassigned').textContent).toContain('1');
    expect(screen.getByTestId('unassigned-chip-P4')).toBeDefined();
  });
});
