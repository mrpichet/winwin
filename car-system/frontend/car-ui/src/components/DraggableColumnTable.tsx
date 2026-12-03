import { useState, type ReactNode } from 'react';

/** นิยามคอลัมน์ของตาราง. */
export interface ColumnDef<T> {
  /** รหัสคอลัมน์ (ใช้ในลำดับคอลัมน์ที่บันทึก) */
  key: string;
  /** หัวคอลัมน์ */
  header: string;
  /** เนื้อหาในเซลล์ */
  render: (row: T, index: number) => ReactNode;
  /** จัดชิดขวา (ตัวเลข) */
  numeric?: boolean;
}

/**
 * ย้ายรายการในลำดับ (คืน array ใหม่ ไม่แก้ของเดิม).
 * @param order ลำดับเดิม
 * @param from ตำแหน่งต้นทาง
 * @param to ตำแหน่งปลายทาง
 * @returns ลำดับใหม่
 */
export function moveColumn(order: readonly string[], from: number, to: number): string[] {
  // Step 1: ตำแหน่งไม่ถูกต้อง หรือไม่ได้ย้าย → คืนสำเนาเดิม
  const next = [...order];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) {
    return next;
  }
  // Step 2: ตัดออกแล้วแทรกที่ใหม่
  const [item] = next.splice(from, 1);
  if (item !== undefined) {
    next.splice(to, 0, item);
  }
  return next;
}

/**
 * จัดลำดับคอลัมน์ให้ครบ: คงลำดับที่บันทึกไว้ ตัดคีย์ที่ไม่รู้จัก และเติมคอลัมน์ใหม่ต่อท้าย.
 * @param order ลำดับที่บันทึก
 * @param keys คอลัมน์ทั้งหมด
 * @returns ลำดับที่ใช้แสดง
 */
export function normalizeOrder(order: readonly string[], keys: readonly string[]): string[] {
  // Step 1: คงเฉพาะคีย์ที่รู้จักและไม่ซ้ำ
  const known = order.filter((k, i) => keys.includes(k) && order.indexOf(k) === i);
  // Step 2: เติมคีย์ที่หายไป
  return [...known, ...keys.filter((k) => !known.includes(k))];
}

/**
 * ตารางที่ลากสลับคอลัมน์ได้ (HTML5 drag-and-drop) และใช้แป้นพิมพ์ได้ (ปุ่มย้ายซ้าย/ขวาในหัวคอลัมน์).
 * ไม่ใช้ไลบรารีภายนอก (dnd-kit/TanStack) ตามกติกาห้ามเพิ่ม dependency โดยไม่จำเป็น.
 * @param props ข้อมูล คอลัมน์ ลำดับ และ callback เมื่อลำดับเปลี่ยน
 * @returns JSX
 */
export function DraggableColumnTable<T>({
  caption,
  rows,
  columns,
  order,
  onOrderChange,
  rowKey,
  testId = 'draggable-table',
  emptyText = 'ไม่มีข้อมูล',
  rowActions,
}: {
  caption: string;
  rows: T[];
  columns: ColumnDef<T>[];
  order: string[];
  onOrderChange: (order: string[]) => void;
  rowKey: (row: T, index: number) => string;
  testId?: string;
  emptyText?: string;
  /** ปุ่มจัดการท้ายแถว (คอลัมน์คงที่ ไม่ร่วมการลากสลับ) */
  rowActions?: (row: T, index: number) => ReactNode;
}) {
  // Step 1: ลำดับที่ใช้แสดง และ state ระหว่างลาก
  const keys = columns.map((c) => c.key);
  const shown = normalizeOrder(order, keys);
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  // Step 2: ย้ายคอลัมน์และประกาศให้โปรแกรมอ่านหน้าจอ
  const move = (from: number, to: number) => {
    const next = moveColumn(shown, from, to);
    const label = byKey.get(shown[from] ?? '')?.header ?? '';
    setAnnounce(`ย้ายคอลัมน์ ${label} ไปตำแหน่งที่ ${String(to + 1)} จาก ${String(shown.length)}`);
    onOrderChange(next);
  };
  // Step 3: render
  return (
    <div className="table-wrap">
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
      <table className="table drag-table" data-testid={testId}>
        <caption className="visually-hidden">{caption} (ลากหัวคอลัมน์ หรือใช้ปุ่มลูกศร เพื่อสลับลำดับคอลัมน์)</caption>
        <thead>
          <tr>
            {shown.map((k, i) => {
              const col = byKey.get(k);
              if (!col) return null;
              return (
                <th
                  key={k}
                  scope="col"
                  draggable
                  data-testid={`col-${k}`}
                  className={`drag-th${col.numeric ? ' num' : ''}${dragKey === k ? ' dragging' : ''}${overKey === k && dragKey !== k ? ' drop-target' : ''}`}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', k);
                    setDragKey(k);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setOverKey(k);
                  }}
                  onDragLeave={() => {
                    setOverKey((o) => (o === k ? null : o));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = shown.indexOf(dragKey ?? e.dataTransfer.getData('text/plain'));
                    if (from >= 0) move(from, i);
                    setDragKey(null);
                    setOverKey(null);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setOverKey(null);
                  }}
                >
                  <span className="drag-th-inner">
                    <span className="drag-handle" aria-hidden="true">
                      ⋮⋮
                    </span>
                    <span>{col.header}</span>
                    <span className="drag-th-moves">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`ย้ายคอลัมน์ ${col.header} ไปทางซ้าย`}
                        disabled={i === 0}
                        onClick={() => {
                          move(i, i - 1);
                        }}
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`ย้ายคอลัมน์ ${col.header} ไปทางขวา`}
                        disabled={i === shown.length - 1}
                        onClick={() => {
                          move(i, i + 1);
                        }}
                      >
                        ›
                      </button>
                    </span>
                  </span>
                </th>
              );
            })}
            {rowActions && (
              <th scope="col">
                <span className="visually-hidden">การจัดการ</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={shown.length + (rowActions ? 1 : 0)} className="muted">
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((r, ri) => (
            <tr key={rowKey(r, ri)}>
              {shown.map((k) => {
                const col = byKey.get(k);
                return col ? (
                  <td key={k} className={col.numeric ? 'num' : undefined}>
                    {col.render(r, ri)}
                  </td>
                ) : null;
              })}
              {rowActions && <td>{rowActions(r, ri)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
