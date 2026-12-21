import { Link } from 'react-router';
import { toUiCompletedStep, type FlowListItem } from '../../../api/flowTypes';
import type { YearFormat } from '../../../api/types';
import { formatDateTime } from '../../../lib/date';

export interface FlowDatabaseTableProps {
  items: readonly FlowListItem[];
  caption: string;
  yearFormat: YearFormat;
  onRequestDelete: (flow: FlowListItem) => void;
}

/**
 * ตารางแสดงรายการ CAR Flow ที่ใช้ร่วมกันในทั้ง 3 Database (Organization / Project / Product & Service).
 */
export function FlowDatabaseTable({
  items,
  caption,
  yearFormat,
  onRequestDelete,
}: FlowDatabaseTableProps) {
  return (
    <div className="table-wrap">
      <table className="table" data-testid="flow-list">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">รหัส</th>
            <th scope="col">ชื่อ</th>
            <th scope="col">ขอบเขต</th>
            <th scope="col">ความคืบหน้า</th>
            <th scope="col">แก้ไขล่าสุด</th>
            <th scope="col" className="flow-action-cell">
              <span className="visually-hidden">การทำงาน</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((f) => (
            <tr key={f.id}>
              <td>
                <Link to={`/flows/${encodeURIComponent(f.id)}`}>{f.code}</Link>
              </td>
              <td>{f.title}</td>
              <td>{f.scopeLabel}</td>
              <td>
                {(() => {
                  const done = toUiCompletedStep(f.completedStep);
                  return (
                    <>
                      <progress
                        max={8}
                        value={done}
                        aria-label={`ผ่านแล้ว ${String(done)} จาก 8 ขั้น`}
                      />{' '}
                      {done}/8
                    </>
                  );
                })()}
              </td>
              <td>{formatDateTime(f.updatedAt, yearFormat)}</td>
              <td className="flow-action-cell">
                {f.canEdit && (
                  <button
                    type="button"
                    className="btn flow-delete-button"
                    aria-label={`ลบ CAR Flow ${f.code}`}
                    title={`ลบ ${f.code}`}
                    onClick={() => {
                      onRequestDelete(f);
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2m3 0-1 14H6L5 6" />
                      <path d="M10 11v5m4-5v5" />
                    </svg>
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
