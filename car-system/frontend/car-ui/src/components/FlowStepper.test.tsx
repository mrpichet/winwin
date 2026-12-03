import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FLOW_STEPS } from '../api/flowTypes';
import { FlowStepper } from './FlowStepper';

describe('FlowStepper', () => {
  it('ไปได้เฉพาะขั้นที่ผ่านแล้วและขั้นถัดไป; ขั้นปัจจุบันมี aria-current', () => {
    // Step 1: ผ่านแล้ว 3 ขั้น เปิดขั้นที่ 2
    const onSelect = vi.fn();
    render(<FlowStepper steps={FLOW_STEPS} current={2} completed={3} onSelect={onSelect} />);
    const button = (n: number) => screen.getByTestId<HTMLButtonElement>(`step-${String(n)}`);
    expect(button(4).disabled).toBe(false);
    expect(button(5).disabled).toBe(true);
    expect(button(2).getAttribute('aria-current')).toBe('step');
    // Step 2: กดขั้นที่ทำได้
    fireEvent.click(button(4));
    expect(onSelect).toHaveBeenCalledWith(4);
  });
});
