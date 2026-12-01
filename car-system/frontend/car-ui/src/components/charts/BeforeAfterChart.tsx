import { useState } from 'react';
import type { BeforeAfter } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { VERDICT_LABEL } from '../../lib/labels';
import { ChartFrame, niceMax, truncate, type TooltipState } from './ChartFrame';

const SERIES = [
  { key: 'baseline', label: 'ก่อน (Baseline)', className: 'series-1' },
  { key: 'target', label: 'เป้าหมาย', className: 'series-2' },
  { key: 'measured', label: 'หลังแก้ไข (วัดได้)', className: 'series-3' },
] as const;

/**
 * กราฟเปรียบเทียบก่อน/เป้าหมาย/หลัง ของ KPI แต่ละมาตรการ (แท่งกลุ่ม แกนเดียว).
 * @param props ข้อมูลและการคลิกเพื่อไปที่ CAR
 * @returns JSX
 */
export function BeforeAfterChart({ data, onSelect }: { data: BeforeAfter[]; onSelect?: (carId: string) => void }) {
  // Step 1: ขนาดและสเกล
  const W = 560;
  const H = 260;
  const pad = { l: 44, r: 12, t: 12, b: 52 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...data.flatMap((d) => [d.baseline ?? 0, d.target ?? 0, d.measured ?? 0])));
  const slot = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.max(5, Math.min(18, (slot * 0.7) / 3));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const [tip, setTip] = useState<TooltipState | null>(null);
  // Step 2: render
  return (
    <ChartFrame
      title="ผลก่อน/หลังแก้ไข (KPI)"
      description={`เปรียบเทียบค่า baseline เป้าหมาย และค่าที่วัดได้ของ ${data.length} มาตรการ`}
      width={W}
      height={H}
      tooltip={tip}
      legend={SERIES.map((s) => ({ label: s.label, className: s.className }))}
      table={{
        headers: ['CAR', 'มาตรการ', 'ตัวชี้วัด', 'ก่อน', 'เป้าหมาย', 'หลัง', 'ผล'],
        rows: data.map((d) => [
          d.carCode,
          d.actionTitle,
          d.metricName ?? '-',
          formatNumber(d.baseline),
          formatNumber(d.target),
          formatNumber(d.measured),
          d.verdict ? VERDICT_LABEL[d.verdict] : '-',
        ]),
      }}
    >
      {[0, max / 2, max].map((t) => (
        <g key={t} className="chart-grid">
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="chart-axis">
            {formatNumber(t)}
          </text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = pad.l + slot * i + slot / 2;
        const show = () => {
          setTip({
            x: cx,
            y: pad.t + 10,
            lines: [
              `${d.carCode}: ${d.actionTitle}`,
              `ก่อน ${formatNumber(d.baseline)} · เป้า ${formatNumber(d.target)} · หลัง ${formatNumber(d.measured)}`,
              `ผล: ${d.verdict ? VERDICT_LABEL[d.verdict] : '-'}`,
            ],
          });
        };
        return (
          <g
            key={`${d.carId}-${String(i)}`}
            className={`chart-bar-group${onSelect ? ' clickable' : ''}`}
            tabIndex={0}
            role={onSelect ? 'button' : 'listitem'}
            aria-label={`${d.carCode} ${d.actionTitle} ก่อน ${formatNumber(d.baseline)} เป้า ${formatNumber(d.target)} หลัง ${formatNumber(d.measured)}`}
            onMouseEnter={show}
            onFocus={show}
            onMouseLeave={() => {
              setTip(null);
            }}
            onBlur={() => {
              setTip(null);
            }}
            onClick={() => onSelect?.(d.carId)}
            onKeyDown={(e) => {
              if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onSelect(d.carId);
              }
            }}
          >
            <rect x={cx - slot / 2} y={pad.t} width={slot} height={plotH} className="chart-hit" />
            {SERIES.map((s, j) => {
              const v = d[s.key];
              if (v === null) {
                return null;
              }
              const x = cx - (barW * 3 + 4) / 2 + j * (barW + 2);
              return <rect key={s.key} x={x} y={y(v)} width={barW} height={pad.t + plotH - y(v)} rx={2} className={`chart-bar ${s.className}`} />;
            })}
            <text x={cx} y={H - pad.b + 16} textAnchor="middle" className="chart-axis">
              {truncate(d.carCode, 14)}
            </text>
          </g>
        );
      })}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="chart-baseline" />
    </ChartFrame>
  );
}
