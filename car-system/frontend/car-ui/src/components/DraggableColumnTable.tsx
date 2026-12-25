import { useState, type ReactNode } from 'react';
import { reorderList } from '../lib/listUtils';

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
  /** ตรึงคอลัมน์ไว้ด้านซ้ายสุด (ไม่เลื่อนตามแนวนอน) */
  sticky?: boolean;
}

/**
 * ย้ายรายการในลำดับ (คืน array ใหม่ ไม่แก้ของเดิม).
 * @param order ลำดับเดิม
 * @param from ตำแหน่งต้นทาง
 * @param to ตำแหน่งปลายทาง
 * @returns ลำดับใหม่
 */
export function moveColumn(order: readonly string[], from: number, to: number): string[] {
  return reorderList(order, from, to);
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
  onRowReorder,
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
  /** Callback เมื่อผู้ใช้ลากสลับลำดับแถว (Drag-and-Drop) */
  onRowReorder?: (fromIndex: number, toIndex: number) => void;
}) {
  // Step 1: ลำดับที่ใช้แสดง และ state ระหว่างลาก
  const keys = columns.map((c) => c.key);
  const shown = normalizeOrder(order, keys);
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [dragRowIdx, setDragRowIdx] = useState<number | null>(null);
  const [overRowIdx, setOverRowIdx] = useState<number | null>(null);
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
              const isSticky = Boolean(col.sticky);
              return (
                <th
                  key={k}
                  scope="col"
                  draggable={!isSticky}
                  data-testid={`col-${k}`}
                  className={`drag-th${col.numeric ? ' num' : ''}${isSticky ? ' sticky-col' : ''}${dragKey === k ? ' dragging' : ''}${overKey === k && dragKey !== k && !isSticky ? ' drop-target' : ''}`}
                  onDragStart={(e) => {
                    if (isSticky) return;
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', k);
                    setDragKey(k);
                  }}
                  onDragOver={(e) => {
                    if (isSticky) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setOverKey(k);
                  }}
                  onDragLeave={() => {
                    setOverKey((o) => (o === k ? null : o));
                  }}
                  onDrop={(e) => {
                    if (isSticky) return;
                    e.preventDefault();
                    const from = shown.indexOf(dragKey ?? e.dataTransfer.getData('text/plain'));
                    if (from >= 0 && !byKey.get(shown[from] ?? '')?.sticky) move(from, i);
                    setDragKey(null);
                    setOverKey(null);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setOverKey(null);
                  }}
                >
                  <span className="drag-th-inner">
                    {!isSticky && (
                      <span className="drag-handle" aria-hidden="true">
                        ⋮⋮
                      </span>
                    )}
                    <span>{col.header}</span>
                    {!isSticky && (
                      <span className="drag-th-moves">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`ย้ายคอลัมน์ ${col.header} ไปทางซ้าย`}
                          disabled={i === 0 || Boolean(byKey.get(shown[i - 1] ?? '')?.sticky)}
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
                    )}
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
            <tr
              key={rowKey(r, ri)}
              draggable={Boolean(onRowReorder)}
              className={overRowIdx === ri && dragRowIdx !== ri ? 'row-drop-target' : undefined}
              data-testid={`${testId}-row-${String(ri)}`}
              onDragStart={(e) => {
                if (!onRowReorder) return;
                setDragRowIdx(ri);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/row-index', String(ri));
              }}
              onDragOver={(e) => {
                if (!onRowReorder || dragRowIdx === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setOverRowIdx(ri);
              }}
              onDragLeave={() => {
                setOverRowIdx((prev) => (prev === ri ? null : prev));
              }}
              onDrop={(e) => {
                if (!onRowReorder || dragRowIdx === null) return;
                e.preventDefault();
                if (dragRowIdx !== ri) {
                  onRowReorder(dragRowIdx, ri);
                }
                setDragRowIdx(null);
                setOverRowIdx(null);
              }}
              onDragEnd={() => {
                setDragRowIdx(null);
                setOverRowIdx(null);
              }}
            >
              {shown.map((k) => {
                const col = byKey.get(k);
                if (!col) return null;
                const cls = [col.numeric ? 'num' : '', col.sticky ? 'sticky-col' : '']
                  .filter(Boolean)
                  .join(' ');
                return (
                  <td key={k} className={cls || undefined}>
                    {col.render(r, ri)}
                  </td>
                );
              })}
              {rowActions && <td>{rowActions(r, ri)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
