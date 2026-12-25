import { useState } from 'react';
import type { ParetoAnalysis } from '../../api/flowTypes';
import { formatNumber } from '../../lib/format';
import { ChartFrame, truncate, type TooltipState } from './ChartFrame';

/**
 * กราฟ Pareto ของ CAR Flow บนแกนเดียว 0–100%: แท่ง = สัดส่วน Score ของหมวด, เส้น = ร้อยละสะสม,
 * เส้นประ = เกณฑ์ 80% และแท่งของกลุ่ม vital few ใช้สีหลัก (กลุ่มอื่นใช้สีจาง) พร้อมป้าย "Vital" (ไม่สื่อด้วยสีอย่างเดียว).
 * ค่า % ทั้งหมดมาจาก backend (ไม่คำนวณซ้ำใน UI).
 * @param props ผล Pareto
 * @returns JSX
 */
export function ScoreParetoChart({ pareto, title = 'Pareto ของหมวดปัญหา (Score = ความถี่ × น้ำหนัก)' }: { pareto: ParetoAnalysis; title?: string }) {
  // Step 1: ขนาดและสเกล
  const W = 600;
  const H = 280;
  const pad = { l: 44, r: 40, t: 18, b: 56 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const pts = pareto.points;
  const slot = pts.length > 0 ? plotW / pts.length : plotW;
  const barW = Math.max(8, Math.min(48, slot * 0.6));
  const y = (pct: number) => pad.t + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;
  const cx = (i: number) => pad.l + slot * i + slot / 2;
  const [tip, setTip] = useState<TooltipState | null>(null);
  const line = pts.map((p, i) => `${String(cx(i))},${String(y(p.cumulativePercent))}`).join(' ');
  const vital = pts.filter((p) => p.vitalFew).length;
  // Step 2: render
  return (
    <ChartFrame
      title={title}
      description={`กราฟ Pareto ${String(pts.length)} หมวด แท่งคือร้อยละของ Score เส้นคือร้อยละสะสม เส้นประคือเกณฑ์ ${String(pareto.threshold)}% กลุ่ม vital few มี ${String(vital)} หมวด`}
      width={W}
      height={H}
      tooltip={tip}
      legend={[
        { label: `Vital few (สะสมถึง ${String(pareto.threshold)}%)`, className: 'series-1' },
        { label: 'Trivial many', className: 'series-muted' },
        { label: 'ร้อยละสะสม (Cum. %)', className: 'series-2', shape: 'line' },
        { label: `เกณฑ์ ${String(pareto.threshold)}%`, className: 'series-threshold', shape: 'line' },
      ]}
      table={{
        headers: ['อันดับ', 'หมวด', 'ความถี่', 'น้ำหนัก', 'Score', '%', 'Cum. %', 'กลุ่ม'],
        rows: pts.map((p, i) => [
          i + 1,
          p.name,
          p.frequency,
          formatNumber(p.weight),
          formatNumber(p.score),
          formatNumber(p.percent),
          formatNumber(p.cumulativePercent),
          p.vitalFew ? 'Vital few' : 'Trivial many',
        ]),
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
      {pts.map((p, i) => {
        const show = () => {
          setTip({
            x: cx(i),
            y: y(Math.max(p.percent, p.cumulativePercent)),
            lines: [
              `#${String(i + 1)} ${p.name}${p.vitalFew ? ' (Vital few)' : ''}`,
              `ความถี่ ${String(p.frequency)} × น้ำหนัก ${formatNumber(p.weight)} = ${formatNumber(p.score)}`,
              `${formatNumber(p.percent)}% · สะสม ${formatNumber(p.cumulativePercent)}%`,
            ],
          });
        };
        return (
          <g
            key={p.groupId}
            className="chart-bar-group"
            tabIndex={0}
            role="listitem"
            data-testid={`pareto-bar-${p.groupId}`}
            data-vital={p.vitalFew ? 'true' : 'false'}
            aria-label={`อันดับ ${String(i + 1)} ${p.name} Score ${formatNumber(p.score)} ร้อยละสะสม ${formatNumber(p.cumulativePercent)}${p.vitalFew ? ' อยู่ในกลุ่ม vital few' : ''}`}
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
              y={y(p.percent)}
              width={barW}
              height={pad.t + plotH - y(p.percent)}
              rx={3}
              className={`chart-bar ${p.vitalFew ? 'series-1' : 'series-muted'}`}
            />
            <text x={cx(i)} y={H - pad.b + 16} textAnchor="middle" className="chart-axis">
              {truncate(p.name, Math.max(4, Math.floor(slot / 7)))}
            </text>
            {p.vitalFew && (
              <text x={cx(i)} y={H - pad.b + 30} textAnchor="middle" className="chart-axis chart-strong">
                ★ Vital
              </text>
            )}
          </g>
        );
      })}
      <line x1={pad.l} x2={W - pad.r} y1={y(pareto.threshold)} y2={y(pareto.threshold)} className="chart-threshold" />
      <text x={W - pad.r + 4} y={y(pareto.threshold) + 4} className="chart-axis">
        {pareto.threshold}%
      </text>
      {pts.length > 0 && <polyline points={line} className="chart-line series-2" fill="none" />}
      {pts.map((p, i) => (
        <circle key={`d-${p.groupId}`} cx={cx(i)} cy={y(p.cumulativePercent)} r={4} className="chart-dot series-2" />
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={pad.t + plotH} y2={pad.t + plotH} className="chart-baseline" />
      {pareto.message && (
        <text x={W / 2} y={H / 2} textAnchor="middle" className="chart-message">
          {pareto.message}
        </text>
      )}
    </ChartFrame>
  );
}
