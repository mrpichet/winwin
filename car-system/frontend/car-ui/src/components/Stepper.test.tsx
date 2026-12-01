import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Stepper } from './Stepper';

describe('Stepper', () => {
  it('ทำเครื่องหมายขั้นที่ผ่านแล้ว ขั้นปัจจุบัน (aria-current) และขั้นที่ยังไม่ถึง', () => {
    // Step 1: อยู่ขั้นกำลังวิเคราะห์
    const { container } = render(<Stepper status="ANALYZING" />);
    const steps = container.querySelectorAll('li.step');
    expect(steps.length).toBe(10);
    expect(container.querySelectorAll('.step-done').length).toBe(3);
    const current = container.querySelector('[aria-current="step"]');
    expect(current?.textContent).toContain('กำลังวิเคราะห์');
    expect(current?.textContent).toContain('ขั้นปัจจุบัน');
  });

  it('สถานะพักใช้สถานะก่อนหน้าเป็นขั้นปัจจุบันและแสดงหมายเหตุ', () => {
    // Step 1: พักระหว่างดำเนินการ
    const { container } = render(<Stepper status="ON_HOLD" previousStatus="IN_PROGRESS" />);
    expect(screen.getByText(/พักไว้/)).toBeTruthy();
    expect(container.querySelector('[aria-current="step"]')?.textContent).toContain('กำลังดำเนินการ');
  });

  it('CAR ที่ไม่รับดำเนินการแสดงหมายเหตุสถานะสิ้นสุด', () => {
    // Step 1: Rejected
    render(<Stepper status="REJECTED" previousStatus="TRIAGED" />);
    expect(screen.getByText(/สถานะสิ้นสุด/)).toBeTruthy();
  });
});
