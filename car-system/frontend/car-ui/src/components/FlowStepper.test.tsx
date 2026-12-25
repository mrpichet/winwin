import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FLOW_STEPS } from '../api/flowTypes';
import { FlowStepper } from './FlowStepper';

describe('FlowStepper / WorkflowStepper (3 Phase Boxes)', () => {
  it('แสดงเฉพาะ 3 กล่องหลักแนวนอน ไม่มีปุ่มขั้นย่อย 1–9 และไม่มีป้าย Steps X–Y', () => {
    render(<FlowStepper steps={FLOW_STEPS} current={6} completed={5} onSelect={vi.fn()} />);

    const box1 = screen.getByTestId<HTMLButtonElement>('phase-select-problem');
    const box2 = screen.getByTestId<HTMLButtonElement>('phase-select-root-cause');
    const box3 = screen.getByTestId<HTMLButtonElement>('phase-select-solution');

    expect(box1.textContent).toContain('Select Problems');
    expect(box2.textContent).toContain('Analyze Root Cause & Propose Action Proposals');
    expect(box3.textContent).toContain('Select Solution');

    expect(box1.getAttribute('data-state')).toBe('done');
    expect(box2.getAttribute('data-state')).toBe('active');
    expect(box3.getAttribute('data-state')).toBe('pending');
    expect(box2.getAttribute('aria-current')).toBe('step');

    // แสดง progress ของระบบ 8 ขั้น (5 / 1 / 2 — ขั้น 1.4 อยู่ใน Select Problems)
    expect(box1.textContent).toContain('5/5');
    expect(box2.textContent).toContain('0/1');
    expect(box3.textContent).toContain('0/2');

    // ต้องไม่มีปุ่มขั้นย่อยหรือป้ายช่วง Steps
    expect(screen.queryByTestId('step-1')).toBeNull();
    expect(screen.queryByText(/Steps 1/)).toBeNull();
    expect(screen.queryByText('ขอบเขตและเทคนิค')).toBeNull();

    // กล่องที่ยังไม่ถึงต้องถูกปิดใช้งาน
    expect(box1.disabled).toBe(false);
    expect(box2.disabled).toBe(false);
    expect(box3.disabled).toBe(true);
  });

  it('คลิกกล่องเฟสแล้วนำทางไปยังขั้นที่ถูกต้องของเฟสนั้น', () => {
    const onSelect = vi.fn();
    render(<FlowStepper steps={FLOW_STEPS} current={5} completed={4} onSelect={onSelect} />);

    fireEvent.click(screen.getByTestId('phase-select-problem'));
    expect(onSelect).toHaveBeenCalledWith(1);
  });
});
