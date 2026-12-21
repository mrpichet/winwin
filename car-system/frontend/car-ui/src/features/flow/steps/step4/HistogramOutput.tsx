import { useMemo, useState } from 'react';
import { formatNumber } from '../../../../lib/format';
import type { TechniqueOutputProps } from './types';

/**
 * ส่วนแสดงผลเทคนิค Histogram ในขั้นที่ 4.
 * เรียงตามความถี่จากมากไปน้อย แสดงเส้นค่าเฉลี่ย (Mean), สถิติสรุป, ร้อยละ และเน้นหมวดที่สูงกว่าค่าเฉลี่ย.
 * @param props ข้อมูล flow และคะแนนแต่ละกลุ่ม
 * @returns JSX
 */
export function HistogramOutput({ scores }: TechniqueOutputProps) {
  const [orientation, setOrientation] = useState<'vertical' | 'horizontal'>('vertical');

  const sorted = useMemo(
    () => [...scores].sort((a, b) => b.frequency - a.frequency || a.name.localeCompare(b.name)),
    [scores],
  );

  const totalFrequency = useMemo(
    () => sorted.reduce((sum, row) => sum + row.frequency, 0),
    [sorted],
  );
  const mean = sorted.length > 0 ? totalFrequency / sorted.length : 0;
  const maxFrequency = Math.max(1, ...sorted.map((row) => row.frequency));
  const topCategory = sorted[0] ?? null;
  const meanPct = Math.min(100, (mean / maxFrequency) * 100);

  return (
    <section className="card technique-output-card" aria-labelledby="output-histogram-h" data-testid="technique-output-HISTOGRAM">
      <header className="technique-output-head">
        <div>
          <h3 id="output-histogram-h">Histogram</h3>
          <p className="muted">
            การกระจายความถี่ของหมวดปัญหา (เรียงจากความถี่มากไปน้อย) — เน้นสีหลักสำหรับหมวดที่สูงกว่าค่าเฉลี่ย (Mean)
          </p>
        </div>
        <div className="button-row">
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="histogram-toggle-view"
            onClick={() => {
              setOrientation((prev) => (prev === 'vertical' ? 'horizontal' : 'vertical'));
            }}
          >
            {orientation === 'vertical' ? 'มุมมองแนวนอน' : 'มุมมองแนวตั้ง'}
          </button>
          <span className="technique-badge">Histogram</span>
        </div>
      </header>

      <div className="technique-kpi-grid" data-testid="histogram-stats">
        <div className="technique-kpi-card" data-testid="histogram-total">
          <span className="technique-kpi-label">Total Frequency</span>
          <strong className="technique-kpi-value">{totalFrequency}</strong>
        </div>
        <div className="technique-kpi-card" data-testid="histogram-mean">
          <span className="technique-kpi-label">Mean (ค่าเฉลี่ย)</span>
          <strong className="technique-kpi-value">{formatNumber(mean, 1)}</strong>
        </div>
        <div className="technique-kpi-card" data-testid="histogram-top">
          <span className="technique-kpi-label">Top Category</span>
          <strong className="technique-kpi-value">
            {topCategory ? `${topCategory.name} (${String(topCategory.frequency)})` : '—'}
          </strong>
        </div>
      </div>

      {sorted.length === 0 ? (
        <p className="hint">ยังไม่มีข้อมูลกลุ่มปัญหาจากขั้นที่ 3</p>
      ) : orientation === 'vertical' ? (
        <div className="histogram-vertical-wrap" data-testid="histogram-vertical">
          <div className="histogram-vertical-plot" role="list" aria-label="กราฟแท่งการกระจายความถี่ตามหมวดปัญหา">
            <div
              className="histogram-mean-line-h"
              style={{ bottom: `${String(meanPct)}%` }}
              data-testid="histogram-mean-line"
            >
              <span className="histogram-mean-tag">Mean: {formatNumber(mean, 1)}</span>
            </div>
            {sorted.map((row) => {
              const heightPct = (row.frequency / maxFrequency) * 100;
              const sharePct = totalFrequency > 0 ? (row.frequency / totalFrequency) * 100 : 0;
              const aboveMean = row.frequency > mean;
              const labelText = `${String(row.frequency)} (${formatNumber(sharePct, 1)}%)`;
              return (
                <div
                  key={row.id}
                  className="histogram-col"
                  role="listitem"
                  data-testid={`histogram-bar-${row.id}`}
                  data-above-mean={aboveMean ? 'true' : 'false'}
                  title={`${row.name}: ${labelText}`}
                >
                  <span className="histogram-col-value">{labelText}</span>
                  <div className="histogram-col-track">
                    <div
                      className={`histogram-col-fill ${aboveMean ? 'histogram-fill-above' : 'histogram-fill-below'}`}
                      style={{ height: `${String(heightPct)}%` }}
                    />
                  </div>
                  <span className="histogram-col-label" title={row.name}>
                    {row.name}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="histogram-legend">
            <span className="histogram-legend-item">
              <span className="histogram-swatch histogram-fill-above" aria-hidden="true" />
              สูงกว่า Mean (&gt; {formatNumber(mean, 1)})
            </span>
            <span className="histogram-legend-item">
              <span className="histogram-swatch histogram-fill-below" aria-hidden="true" />
              ต่ำกว่าหรือเท่ากับ Mean
            </span>
          </div>
        </div>
      ) : (
        <div className="histogram-bars" role="list" aria-label="การกระจายความถี่ตามหมวดปัญหา" data-testid="histogram-horizontal">
          {sorted.map((row) => {
            const widthPct = (row.frequency / maxFrequency) * 100;
            const sharePct = totalFrequency > 0 ? (row.frequency / totalFrequency) * 100 : 0;
            const aboveMean = row.frequency > mean;
            const labelText = `${String(row.frequency)} (${formatNumber(sharePct, 1)}%)`;
            return (
              <div
                key={row.id}
                className="histogram-row"
                role="listitem"
                data-testid={`histogram-bar-${row.id}`}
                data-above-mean={aboveMean ? 'true' : 'false'}
                title={`${row.name}: ${labelText}`}
              >
                <span className="histogram-label" title={row.name}>
                  {row.name}
                </span>
                <div className="histogram-track" aria-hidden="true">
                  <div
                    className={`histogram-fill ${aboveMean ? 'histogram-fill-above' : 'histogram-fill-below'}`}
                    style={{ width: `${String(widthPct)}%` }}
                  />
                  <div
                    className="histogram-mean-line-v"
                    style={{ left: `${String(meanPct)}%` }}
                  />
                </div>
                <span className="histogram-value num">{labelText}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
