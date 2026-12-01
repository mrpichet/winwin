import { useId, useState, type ReactNode } from 'react';

/** ข้อมูล tooltip ที่กำลังแสดง. */
export interface TooltipState {
  x: number;
  y: number;
  lines: string[];
}

/**
 * กรอบกราฟ SVG: มี title/desc สำหรับโปรแกรมอ่านหน้าจอ, tooltip, legend และตารางข้อมูลประกอบ.
 * @param props การตั้งค่า
 * @returns JSX
 */
export function ChartFrame({
  title,
  description,
  width,
  height,
  legend,
  table,
  tooltip,
  children,
}: {
  title: string;
  description: string;
  width: number;
  height: number;
  legend?: { label: string; className: string; shape?: 'bar' | 'line' }[];
  table: { headers: string[]; rows: (string | number)[][] };
  tooltip: TooltipState | null;
  children: ReactNode;
}) {
  // Step 1: id สำหรับ aria
  const id = useId();
  const [showTable, setShowTable] = useState(false);
  // Step 2: render กราฟ + legend + ตาราง
  return (
    <figure className="chart">
      <figcaption className="chart-title">{title}</figcaption>
      {legend && legend.length > 1 && (
        <ul className="chart-legend" aria-label="คำอธิบายสัญลักษณ์">
          {legend.map((l) => (
            <li key={l.label}>
              <span className={`legend-swatch ${l.className} ${l.shape === 'line' ? 'legend-line' : ''}`} aria-hidden="true" />
              {l.label}
            </li>
          ))}
        </ul>
      )}
      <div className="chart-body">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby={`${id}-t ${id}-d`}
          preserveAspectRatio="xMidYMid meet"
        >
          <title id={`${id}-t`}>{title}</title>
          <desc id={`${id}-d`}>{description}</desc>
          {children}
        </svg>
        {tooltip && (
          <div
            className="chart-tooltip"
            role="tooltip"
            style={{ left: `${(tooltip.x / width) * 100}%`, top: `${(tooltip.y / height) * 100}%` }}
          >
            {tooltip.lines.map((l) => (
              <div key={l}>{l}</div>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        className="btn btn-link chart-table-toggle"
        aria-expanded={showTable}
        onClick={() => {
          setShowTable((v) => !v);
        }}
      >
        {showTable ? 'ซ่อนตารางข้อมูล' : 'แสดงตารางข้อมูล'}
      </button>
      {showTable && (
        <table className="table table-compact">
          <caption className="visually-hidden">ข้อมูลของกราฟ {title}</caption>
          <thead>
            <tr>
              {table.headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

/**
 * ค่าสูงสุดของแกนแบบ "สวย" (ปัดขึ้นเป็น 1, 2, 5 × 10^n).
 * @param max ค่าสูงสุดของข้อมูล
 * @returns ค่าสูงสุดของแกน
 */
export function niceMax(max: number): number {
  // Step 1: ค่า 0 หรือติดลบใช้ 1
  if (max <= 0) {
    return 1;
  }
  // Step 2: หาเลขยกกำลังและปัดขึ้น
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/**
 * ตัดข้อความยาวสำหรับป้ายแกน.
 * @param text ข้อความ
 * @param max ความยาวสูงสุด
 * @returns ข้อความที่ตัดแล้ว
 */
export function truncate(text: string, max = 14): string {
  // Step 1: ตัดและเติม …
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
