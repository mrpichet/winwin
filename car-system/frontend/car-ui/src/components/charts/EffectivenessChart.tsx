import { useState } from 'react';
import type { Measure } from '../../api/flowTypes';
import { formatNumber } from '../../lib/format';
import { ChartFrame, truncate, type TooltipState } from './ChartFrame';

/**
 * กราฟก่อน/หลังของตัวชี้วัด: หนึ่งแถวต่อหนึ่งตัวชี้วัด (small multiples แนวนอน) แต่ละแถวใช้สเกลของตัวเอง
 * เพราะตัวชี้วัดมีหน่วยต่างกัน (ไม่ใช้แกนคู่). แสดงค่าเป็นตัวเลขกำกับทุกแท่งและผล "ดีขึ้น/ไม่ดีขึ้น" เป็นข้อความ.
 * @param props ตัวชี้วัด
 * @returns JSX
 */
export function EffectivenessChart({ measures }: { measures: Measure[] }) {
  // Step 1: ขนาด (ความสูงตามจำนวนแถว)
  const W = 600;
  const rowH = 56;
  const pad = { l: 150, r: 120, t: 8, b: 8 };
  const H = pad.t + pad.b + Math.max(1, measures.length) * rowH;
  const plotW = W - pad.l - pad.r;
  const [tip, setTip] = useState<TooltipState | null>(null);
  // Step 2: render
  return (
    <ChartFrame
      title="ผลก่อน/หลังดำเนินมาตรการ"
      description={`กราฟก่อนและหลังของตัวชี้วัด ${String(measures.length)} ตัว แต่ละแถวใช้สเกลของตัวเอง`}
      width={W}
      height={H}
      tooltip={tip}
      legend={[
        { label: 'ก่อน', className: 'series-muted' },
        { label: 'หลัง', className: 'series-1' },
      ]}
      table={{
        headers: ['ตัวชี้วัด', 'ก่อน', 'หลัง', 'ทิศทางที่ดี', 'เปลี่ยนแปลง (%)', 'ผล'],
        rows: measures.map((m) => [
          m.metric,
          formatNumber(m.before),
          formatNumber(m.after),
          m.lowerIsBetter ? 'ค่าน้อยดีกว่า' : 'ค่ามากดีกว่า',
          m.changePercent === null ? '—' : formatNumber(m.changePercent),
          m.improved ? 'ดีขึ้น' : 'ไม่ดีขึ้น',
        ]),
      }}
    >
      {measures.map((m, i) => {
        const top = pad.t + i * rowH;
        const max = Math.max(m.before, m.after, 1e-9);
        const wOf = (v: number) => (v / max) * plotW;
        const show = () => {
          setTip({
            x: pad.l + plotW / 2,
            y: top + 4,
            lines: [m.metric, `ก่อน ${formatNumber(m.before)} → หลัง ${formatNumber(m.after)}`, m.improved ? 'ดีขึ้น' : 'ไม่ดีขึ้น'],
          });
        };
        return (
          <g
            key={m.id}
            className="chart-bar-group"
            tabIndex={0}
            role="listitem"
            data-testid={`eff-row-${m.id}`}
            aria-label={`${m.metric} ก่อน ${formatNumber(m.before)} หลัง ${formatNumber(m.after)} ${m.improved ? 'ดีขึ้น' : 'ไม่ดีขึ้น'}`}
            onMouseEnter={show}
            onFocus={show}
            onMouseLeave={() => {
              setTip(null);
            }}
            onBlur={() => {
              setTip(null);
            }}
          >
            <rect x={0} y={top} width={W} height={rowH} className="chart-hit" />
            <text x={pad.l - 8} y={top + rowH / 2 + 4} textAnchor="end" className="chart-axis">
              {truncate(m.metric, 22)}
            </text>
            <rect x={pad.l} y={top + 10} width={wOf(m.before)} height={14} rx={3} className="chart-bar series-muted" />
            <text x={pad.l + wOf(m.before) + 6} y={top + 21} className="chart-axis">
              ก่อน {formatNumber(m.before)}
            </text>
            <rect x={pad.l} y={top + 30} width={wOf(m.after)} height={14} rx={3} className="chart-bar series-1" />
            <text x={pad.l + wOf(m.after) + 6} y={top + 41} className="chart-axis">
              หลัง {formatNumber(m.after)}
            </text>
            <text x={W - 4} y={top + rowH / 2 + 4} textAnchor="end" className="chart-axis chart-strong">
              {m.improved ? '✓ ดีขึ้น' : '✗ ไม่ดีขึ้น'}
            </text>
          </g>
        );
      })}
      {measures.length === 0 && (
        <text x={W / 2} y={H / 2 + 4} textAnchor="middle" className="chart-message">
          ยังไม่มีตัวชี้วัด
        </text>
      )}
    </ChartFrame>
  );
}
