import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('แสดงป้ายภาษาไทยและโทนสีตามกลุ่มสถานะ', () => {
    // Step 1: ปิดแล้ว = success
    const { container, rerender } = render(<StatusBadge status="CLOSED" />);
    expect(screen.getByText('ปิดแล้ว')).toBeTruthy();
    expect(container.querySelector('.badge-success')).not.toBeNull();
    // Step 2: ไม่รับดำเนินการ = danger
    rerender(<StatusBadge status="REJECTED" />);
    expect(container.querySelector('.badge-danger')?.textContent).toBe('ไม่รับดำเนินการ');
    // Step 3: สถานะระหว่างทาง = info
    rerender(<StatusBadge status="ANALYZING" />);
    expect(container.querySelector('.badge-info')).not.toBeNull();
  });

  it('สถานะพักแสดงสถานะก่อนหน้าด้วย', () => {
    // Step 1: ON_HOLD จาก ANALYZING
    const { container } = render(<StatusBadge status="ON_HOLD" previous="ANALYZING" />);
    const badge = container.querySelector('.badge');
    expect(badge?.textContent).toContain('กำลังวิเคราะห์');
    expect(badge?.getAttribute('data-status')).toBe('ON_HOLD');
    expect(badge?.classList.contains('badge-warning')).toBe(true);
  });
});
