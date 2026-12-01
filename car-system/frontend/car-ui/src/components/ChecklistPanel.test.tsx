import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChecklistPanel } from './ChecklistPanel';

describe('ChecklistPanel', () => {
  it('นับรายการที่ผ่าน และบอกผู้อ่านหน้าจอว่าผ่าน/ไม่ผ่าน', () => {
    // Step 1: 1 ใน 2 ผ่าน
    render(
      <ChecklistPanel
        title="ก่อนยืนยันสาเหตุ"
        items={[
          { id: 'a', label: 'มีหลักฐาน', ok: true },
          { id: 'b', label: 'ไม่ใช่วิธีระดมความคิดอย่างเดียว', ok: false, detail: 'ใช้ Fishbone อย่างเดียว' },
        ]}
        warnings={['ผู้ยืนยันเป็นผู้วิเคราะห์เอง']}
      />,
    );
    const region = screen.getByRole('region', { name: 'ก่อนยืนยันสาเหตุ' });
    expect(within(region).getByText('(1/2 ผ่าน)')).toBeTruthy();
    expect(within(region).getByText('ผ่าน:')).toBeTruthy();
    expect(within(region).getByText('ยังไม่ผ่าน:')).toBeTruthy();
    expect(within(region).getByText(/ใช้ Fishbone อย่างเดียว/)).toBeTruthy();
    expect(within(region).getByRole('list', { name: 'คำเตือน' }).textContent).toContain('ผู้ยืนยันเป็นผู้วิเคราะห์เอง');
  });

  it('ไม่มีรายการแสดงข้อความว่างและไม่แสดงตัวนับ', () => {
    // Step 1: ว่าง
    const { container } = render(<ChecklistPanel title="เงื่อนไข" items={[]} emptyText="ผ่านทุกเงื่อนไขแล้ว" />);
    expect(screen.getByText('ผ่านทุกเงื่อนไขแล้ว')).toBeTruthy();
    expect(container.querySelector('.checklist-count')).toBeNull();
  });
});
