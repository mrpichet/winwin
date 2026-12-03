import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DraggableColumnTable, moveColumn, normalizeOrder, type ColumnDef } from './DraggableColumnTable';

interface Row {
  id: string;
  name: string;
  qty: number;
}

const COLUMNS: ColumnDef<Row>[] = [
  { key: 'id', header: 'รหัส', render: (r) => r.id },
  { key: 'name', header: 'ชื่อ', render: (r) => r.name },
  { key: 'qty', header: 'จำนวน', numeric: true, render: (r) => r.qty },
];

/**
 * ตารางที่เก็บลำดับคอลัมน์ไว้ใน state (จำลองการใช้งานจริง).
 * @returns JSX
 */
function Harness() {
  // Step 1: state ของลำดับคอลัมน์
  const [order, setOrder] = useState(['id', 'name', 'qty']);
  return (
    <DraggableColumnTable
      caption="ทดสอบ"
      rows={[{ id: 'A', name: 'แอปเปิล', qty: 3 }]}
      columns={COLUMNS}
      order={order}
      onOrderChange={setOrder}
      rowKey={(r) => r.id}
    />
  );
}

/**
 * ลำดับหัวคอลัมน์ที่แสดง.
 * @param container DOM
 * @returns รหัสคอลัมน์
 */
function headers(container: HTMLElement): string[] {
  // Step 1: อ่าน data-testid
  return [...container.querySelectorAll('th[data-testid]')].map((th) => th.getAttribute('data-testid')?.replace('col-', '') ?? '');
}

describe('moveColumn / normalizeOrder', () => {
  it('ย้ายตำแหน่งโดยไม่แก้ array เดิม และไม่ทำอะไรเมื่อตำแหน่งผิด', () => {
    // Step 1: ย้ายปกติ
    const order = ['a', 'b', 'c', 'd'];
    expect(moveColumn(order, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveColumn(order, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(order).toEqual(['a', 'b', 'c', 'd']);
    // Step 2: ตำแหน่งนอกช่วง
    expect(moveColumn(order, -1, 2)).toEqual(order);
    expect(moveColumn(order, 1, 9)).toEqual(order);
  });

  it('ตัดคีย์ที่ไม่รู้จักหรือซ้ำ และเติมคอลัมน์ที่ขาดต่อท้าย', () => {
    // Step 1: ลำดับเก่าที่มีคีย์แปลกปลอม
    expect(normalizeOrder(['qty', 'x', 'qty', 'id'], ['id', 'name', 'qty'])).toEqual(['qty', 'id', 'name']);
  });
});

describe('DraggableColumnTable', () => {
  it('ปุ่มย้ายซ้าย/ขวา (แป้นพิมพ์) สลับคอลัมน์และประกาศผลให้โปรแกรมอ่านหน้าจอ', () => {
    // Step 1: render
    const { container } = render(<Harness />);
    expect(headers(container)).toEqual(['id', 'name', 'qty']);
    // Step 2: ย้าย "จำนวน" ไปทางซ้าย
    fireEvent.click(screen.getByRole('button', { name: 'ย้ายคอลัมน์ จำนวน ไปทางซ้าย' }));
    expect(headers(container)).toEqual(['id', 'qty', 'name']);
    expect(screen.getByText(/ย้ายคอลัมน์ จำนวน ไปตำแหน่งที่ 2 จาก 3/)).toBeTruthy();
    // Step 3: ปุ่มของคอลัมน์แรกย้ายซ้ายไม่ได้
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'ย้ายคอลัมน์ รหัส ไปทางซ้าย' }).disabled).toBe(true);
    // Step 4: เซลล์ข้อมูลตามลำดับใหม่
    const cells = [...container.querySelectorAll('tbody td')].map((td) => td.textContent);
    expect(cells).toEqual(['A', '3', 'แอปเปิล']);
  });

  it('ลากหัวคอลัมน์ไปวางบนอีกคอลัมน์ (HTML5 drag-and-drop)', () => {
    // Step 1: render
    const { container } = render(<Harness />);
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
      effectAllowed: '',
      dropEffect: '',
    };
    // Step 2: ลาก "จำนวน" ไปวางที่ "รหัส"
    fireEvent.dragStart(screen.getByTestId('col-qty'), { dataTransfer });
    fireEvent.dragOver(screen.getByTestId('col-id'), { dataTransfer });
    fireEvent.drop(screen.getByTestId('col-id'), { dataTransfer });
    expect(headers(container)).toEqual(['qty', 'id', 'name']);
  });
});
