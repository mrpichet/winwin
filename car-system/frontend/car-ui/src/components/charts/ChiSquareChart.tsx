import { useState } from 'react';
import type { ChiSquareResult } from '../../api/flowTypes';
import { formatNumber } from '../../lib/format';
import { ChartFrame, niceMax, truncate, type TooltipState } from './ChartFrame';

/**
 * กราฟ observed เทียบ expected ของ chi-square goodness-of-fit: แท่ง = ความถี่ที่พบ, ขีดแนวนอน = ความถี่คาดหวัง (H0 สม่ำเสมอ).
 * หมวดที่ |standardized residual| เกินค่าวิกฤต (เช่น 1.96 ที่ alpha 0.05) ใช้สีเน้นพร้อมเครื่องหมาย "*" (ไม่สื่อด้วยสีอย่างเดียว).
 * @param props ผลการทดสอบ
 * @returns JSX
 */
export function ChiSquareChart({ result }: { result: ChiSquareResult }) {
  // Step 1: ขนาดและสเกล
  const W = 600;
  const H = 280;
  const pad = { l: 48, r: 16, t: 18, b: 56 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const rows = result.rows;
  const max = niceMax(Math.max(0, ...rows.map((r) => Math.max(r.observed, r.expected))));
  const slot = rows.length > 0 ? plotW / rows.length : plotW;
  const barW = Math.max(8, Math.min(48, slot * 0.55));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const cx = (i: number) => pad.l + slot * i + slot / 2;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const [tip, setTip] = useState<TooltipState | null>(null);
  const crit = formatNumber(result.criticalResidual);
  // Step 2: render
  return (
    <ChartFrame
      title="ความถี่ที่พบ (Observed) เทียบความถี่คาดหวัง (Expected)"
      description={`กราฟ ${String(rows.length)} หมวด แท่งคือความถี่ที่พบ ขีดแนวนอนคือความถี่คาดหวังภายใต้ H0 หมวดที่ |residual| > ${crit} ถูกเน้น`}
      width={W}
      height={H}
      tooltip={tip}
      legend={[
        { label: 'Observed', className: 'series-1' },
        { label: `Observed ที่ |r| > ${crit} (*)`, className: 'series-alert' },
        { label: 'Expected (H0)', className: 'series-2', shape: 'line' },
      ]}
      table={{
        headers: ['หมวด', 'Observed', 'Expected', 'Std. residual', `|r| > ${crit}`],
        rows: rows.map((r) => [r.name, r.observed, formatNumber(r.expected), formatNumber(r.residual), r.significant ? 'ใช่' : '—']),
      }}
    >
      {ticks.map((t) => (
        <g key={t} className="chart-grid">
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="chart-axis">
            {formatNumber(t, t % 1 === 0 ? 0 : 1)}
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const show = () => {
          setTip({
            x: cx(i),
            y: y(Math.max(r.observed, r.expected)),
            lines: [r.name, `Observed ${String(r.observed)} · Expected ${formatNumber(r.expected)}`, `Std. residual ${formatNumber(r.residual)}${r.significant ? ' (มีนัยสำคัญ)' : ''}`],
          });
        };
        return (
          <g
            key={r.groupId}
            className="chart-bar-group"
            tabIndex={0}
            role="listitem"
            data-testid={`chi-bar-${r.groupId}`}
            data-significant={r.significant ? 'true' : 'false'}
            aria-label={`${r.name} พบ ${String(r.observed)} คาดหวัง ${formatNumber(r.expected)} residual ${formatNumber(r.residual)}${r.significant ? ' มีนัยสำคัญ' : ''}`}
            onMouseEnter={show}
            onFocus={show}
            onMouseLeave={() => {
              setTip(null);
            }}
            onBlur={() => {
              setTip(null);
            }}
          >
            <rect x={cx(i) - slot / 2} y={pad.t} width={slot} height={plotH} className="chart-hit" />
            <rect
              x={cx(i) - barW / 2}
              y={y(r.observed)}
              width={barW}
              height={pad.t + plotH - y(r.observed)}
              rx={3}
              className={`chart-bar ${r.significant ? 'series-alert' : 'series-1'}`}
            />
            <line x1={cx(i) - barW / 2 - 6} x2={cx(i) + barW / 2 + 6} y1={y(r.expected)} y2={y(r.expected)} className="chart-expected" />
            {r.significant && (
              <text x={cx(i)} y={y(Math.max(r.observed, r.expected)) - 6} textAnchor="middle" className="chart-axis chart-strong">
                *
              </text>
            )}
            <text x={cx(i)} y={H - pad.b + 16} textAnchor="middle" className="chart-axis">
              {truncate(r.name, Math.max(4, Math.floor(slot / 7)))}
            </text>
          </g>
        );
      })}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="chart-baseline" />
      {rows.length === 0 && (
        <text x={W / 2} y={H / 2} textAnchor="middle" className="chart-message">
          ไม่มีข้อมูล
        </text>
      )}
    </ChartFrame>
  );
}
