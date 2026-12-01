import { useState } from 'react';
import type { ParetoResult } from '../../api/types';
import { formatPercent } from '../../lib/format';
import { ChartFrame, truncate, type TooltipState } from './ChartFrame';

/**
 * กราฟ Pareto บนแกนเดียว (0–100%): แท่ง = สัดส่วนคะแนนของแต่ละรายการ, เส้น = ร้อยละสะสม (Cum. %) จาก backend.
 * ไม่คำนวณ Cum. % ซ้ำใน UI — ใช้ค่าที่ backend ปัดเศษแล้ว.
 * @param props ผล Pareto และตัวเลือกรายการ
 * @returns JSX
 */
export function ParetoChart({
  result,
  title = 'Pareto ของปัญหาที่เสนอ',
  onSelect,
}: {
  result: ParetoResult;
  title?: string;
  onSelect?: (id: string) => void;
}) {
  // Step 1: ขนาด
  const W = 560;
  const H = 260;
  const pad = { l: 44, r: 16, t: 14, b: 52 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const rows = result.rows;
  const slot = rows.length > 0 ? plotW / rows.length : plotW;
  const barW = Math.max(8, Math.min(48, slot * 0.6));
  const y = (pct: number) => pad.t + plotH - (pct / 100) * plotH;
  const share = (score: number) => (result.total > 0 ? (score / result.total) * 100 : 0);
  const [tip, setTip] = useState<TooltipState | null>(null);
  // Step 2: จุดของเส้นสะสม
  const points = rows
    .filter((r) => r.cumulativePercent !== null)
    .map((r) => `${pad.l + slot * (r.rank - 1) + slot / 2},${y(r.cumulativePercent ?? 0)}`)
    .join(' ');
  // Step 3: render
  return (
    <ChartFrame
      title={title}
      description={`กราฟ Pareto ${rows.length} รายการ แท่งแสดงสัดส่วนคะแนน เส้นแสดงร้อยละสะสม ผลรวมคะแนน ${result.total}`}
      width={W}
      height={H}
      tooltip={tip}
      legend={[
        { label: 'สัดส่วนคะแนน (%)', className: 'series-1' },
        { label: 'ร้อยละสะสม (Cum. %)', className: 'series-2', shape: 'line' },
      ]}
      table={{
        headers: ['อันดับ', 'หมวด', 'ความถี่', 'น้ำหนัก', 'คะแนน', 'Cum.', 'Cum. %'],
        rows: rows.map((r) => [r.rank, r.category, r.frequency, r.weight, r.score, r.cumulative, formatPercent(r.cumulativePercent)]),
      }}
    >
      {[0, 20, 40, 60, 80, 100].map((t) => (
        <g key={t} className="chart-grid">
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="chart-axis">
            {t}%
          </text>
        </g>
      ))}
      {rows.map((r) => {
        const cx = pad.l + slot * (r.rank - 1) + slot / 2;
        const s = share(r.score);
        const show = () => {
          setTip({
            x: cx,
            y: y(Math.max(s, r.cumulativePercent ?? 0)),
            lines: [`#${r.rank} ${r.category}`, `คะแนน ${r.score} (${s.toFixed(2)}%)`, `Cum. ${r.cumulative} / Cum. % ${formatPercent(r.cumulativePercent)}`],
          });
        };
        return (
          <g
            key={r.id}
            className={`chart-bar-group${onSelect ? ' clickable' : ''}`}
            tabIndex={0}
            role={onSelect ? 'button' : 'listitem'}
            aria-label={`อันดับ ${r.rank} ${r.category} คะแนน ${r.score} ร้อยละสะสม ${formatPercent(r.cumulativePercent)}`}
            onMouseEnter={show}
            onFocus={show}
            onMouseLeave={() => {
              setTip(null);
            }}
            onBlur={() => {
              setTip(null);
            }}
            onClick={() => onSelect?.(r.id)}
            onKeyDown={(e) => {
              if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onSelect(r.id);
              }
            }}
          >
            <rect x={cx - slot / 2} y={pad.t} width={slot} height={plotH} className="chart-hit" />
            <rect x={cx - barW / 2} y={y(s)} width={barW} height={pad.t + plotH - y(s)} rx={3} className="chart-bar series-1" />
            <text x={cx} y={H - pad.b + 16} textAnchor="middle" className="chart-axis">
              {truncate(r.category, Math.max(4, Math.floor(slot / 7)))}
            </text>
          </g>
        );
      })}
      {points && <polyline points={points} className="chart-line series-2" fill="none" />}
      {rows
        .filter((r) => r.cumulativePercent !== null)
        .map((r) => (
          <circle
            key={`p-${r.id}`}
            cx={pad.l + slot * (r.rank - 1) + slot / 2}
            cy={y(r.cumulativePercent ?? 0)}
            r={4}
            className="chart-dot series-2"
          />
        ))}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="chart-baseline" />
      {result.message && (
        <text x={W / 2} y={H / 2} textAnchor="middle" className="chart-message">
          {result.message}
        </text>
      )}
    </ChartFrame>
  );
}
