import { useState } from 'react';
import { ChartFrame, niceMax, truncate, type TooltipState } from './ChartFrame';

/** ข้อมูลหนึ่งแท่ง. */
export interface BarDatum {
  key: string;
  label: string;
  value: number;
}

/**
 * กราฟแท่งแนวตั้งชุดเดียว (SVG เขียนเอง): tooltip เมื่อ hover/โฟกัส, คลิกหรือกด Enter เพื่อกรองรายการ.
 * @param props การตั้งค่า
 * @returns JSX
 */
export function BarChart({
  title,
  description,
  data,
  valueLabel = 'จำนวน',
  format = (v: number) => String(v),
  onSelect,
}: {
  title: string;
  description: string;
  data: BarDatum[];
  valueLabel?: string;
  format?: (v: number) => string;
  onSelect?: (key: string) => void;
}) {
  // Step 1: ขนาดและสเกล
  const W = 520;
  const H = 240;
  const pad = { l: 40, r: 12, t: 12, b: 48 };
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const slot = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.max(6, Math.min(40, slot * 0.6));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const [tip, setTip] = useState<TooltipState | null>(null);
  const ticks = [0, max / 2, max];
  // Step 2: render
  return (
    <ChartFrame
      title={title}
      description={description}
      width={W}
      height={H}
      tooltip={tip}
      table={{ headers: ['รายการ', valueLabel], rows: data.map((d) => [d.label, format(d.value)]) }}
    >
      {ticks.map((t) => (
        <g key={t} className="chart-grid">
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="chart-axis">
            {format(t)}
          </text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = pad.l + slot * i + slot / 2;
        const h = Math.max(0, pad.t + plotH - y(d.value));
        const show = () => {
          setTip({ x: cx, y: y(d.value), lines: [d.label, `${valueLabel}: ${format(d.value)}`] });
        };
        return (
          <g
            key={d.key}
            className={`chart-bar-group${onSelect ? ' clickable' : ''}`}
            tabIndex={0}
            role={onSelect ? 'button' : 'listitem'}
            aria-label={`${d.label}: ${format(d.value)}${onSelect ? ' (กดเพื่อกรองรายการ)' : ''}`}
            onMouseEnter={show}
            onFocus={show}
            onMouseLeave={() => {
              setTip(null);
            }}
            onBlur={() => {
              setTip(null);
            }}
            onClick={() => onSelect?.(d.key)}
            onKeyDown={(e) => {
              if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onSelect(d.key);
              }
            }}
          >
            {/* พื้นที่รับเมาส์กว้างกว่าแท่ง */}
            <rect x={cx - slot / 2} y={pad.t} width={slot} height={plotH} className="chart-hit" />
            <rect x={cx - barW / 2} y={y(d.value)} width={barW} height={h} rx={3} className="chart-bar series-1" />
            <text x={cx} y={H - pad.b + 16} textAnchor="middle" className="chart-axis">
              {truncate(d.label, Math.max(4, Math.floor(slot / 7)))}
            </text>
          </g>
        );
      })}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="chart-baseline" />
    </ChartFrame>
  );
}
