import { useMemo, useState } from 'react';
import {
  computeHistogram,
  extractMetricItems,
  formatEdge,
  MAX_HISTOGRAM_BINS,
} from './histogramMath';
import {
  loadHistogramSettings,
  saveHistogramSettings,
  type HistogramBinSettings,
} from './step4Storage';
import type { TechniqueOutputProps } from './types';

function parseDraftNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function buildNiceYTicks(maxY: number): { yTop: number; ticks: number[] } {
  const safeMax = Math.max(1, maxY);
  const rawStep = safeMax / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const residual = rawStep / magnitude;
  const niceFactor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  const step = Math.max(1, niceFactor * magnitude);
  const yTop = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= yTop + 1e-9; v += step) {
    ticks.push(Math.round(v * 1000) / 1000);
  }
  return { yTop: Math.max(1, yTop), ticks };
}

/**
 * ส่วนแสดงผลเทคนิค Histogram ในหน้าคำนวณวิเคราะห์:
 * - แสดงการกระจายตัวของคอลัมน์ metric value จากตารางรวบรวมปัญหา
 * - รองรับการกำหนด Bin Width, Min, Max แบบทศนิยม (step="any") พร้อมปุ่มรีเซ็ตเป็น Auto
 * - แสดงเส้นโค้งการแจกแจงปกติ (Normal density, scaled to counts) ซ้อนทับบนกราฟแท่ง
 */
export function HistogramOutput({ flow }: TechniqueOutputProps) {
  const [settings, setSettings] = useState<HistogramBinSettings>(() => loadHistogramSettings(flow.id));
  const [widthDraft, setWidthDraft] = useState<string>(() =>
    settings.binWidth === null ? '' : String(settings.binWidth),
  );
  const [minDraft, setMinDraft] = useState<string>(() =>
    settings.binMin === null ? '' : String(settings.binMin),
  );
  const [maxDraft, setMaxDraft] = useState<string>(() =>
    settings.binMax === null ? '' : String(settings.binMax),
  );
  const [hoveredBinIndex, setHoveredBinIndex] = useState<number | null>(null);

  const metricItems = useMemo(() => extractMetricItems(flow.problems), [flow.problems]);
  const values = useMemo(() => metricItems.map((item) => item.metricValue), [metricItems]);

  const widthNumber = parseDraftNumber(widthDraft);
  const minNumber = parseDraftNumber(minDraft);
  const maxNumber = parseDraftNumber(maxDraft);
  const widthInvalid = widthDraft.trim() !== '' && (widthNumber === null || widthNumber <= 0);

  const computed = useMemo(
    () =>
      computeHistogram(values, {
        binWidth: widthInvalid ? 0 : widthNumber,
        binMin: minNumber,
        binMax: maxNumber,
        items: metricItems,
      }),
    [values, widthInvalid, widthNumber, minNumber, maxNumber, metricItems],
  );

  const hoveredBin =
    hoveredBinIndex !== null ? (computed.bins[hoveredBinIndex] ?? null) : null;

  const persistSettings = (next: HistogramBinSettings) => {
    setSettings(next);
    saveHistogramSettings(flow.id, next);
  };

  const handleWidthChange = (raw: string) => {
    setWidthDraft(raw);
    const parsed = parseDraftNumber(raw);
    if (raw.trim() === '') {
      persistSettings({ ...settings, binWidth: null });
    } else if (parsed !== null && parsed > 0) {
      persistSettings({ ...settings, binWidth: parsed });
    }
  };

  const handleMinChange = (raw: string) => {
    setMinDraft(raw);
    const parsed = parseDraftNumber(raw);
    if (raw.trim() === '' || parsed !== null) {
      persistSettings({ ...settings, binMin: raw.trim() === '' ? null : parsed });
    }
  };

  const handleMaxChange = (raw: string) => {
    setMaxDraft(raw);
    const parsed = parseDraftNumber(raw);
    if (raw.trim() === '' || parsed !== null) {
      persistSettings({ ...settings, binMax: raw.trim() === '' ? null : parsed });
    }
  };

  const handleReset = () => {
    setWidthDraft('');
    setMinDraft('');
    setMaxDraft('');
    persistSettings({ binWidth: null, binMin: null, binMax: null });
  };

  const hasCustomSettings =
    widthDraft.trim() !== '' || minDraft.trim() !== '' || maxDraft.trim() !== '';

  // SVG layout dimensions
  const svgW = 720;
  const svgH = 310;
  const padL = 56;
  const padR = 24;
  const padT = 30;
  const padB = 58;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { yTop, ticks: yTicks } = buildNiceYTicks(computed.maxY);
  const xStart = computed.rangeMin;
  const xEnd = computed.rangeMax;
  const xSpan = Math.max(1e-9, xEnd - xStart);

  const mapX = (x: number) => padL + ((x - xStart) / xSpan) * plotW;
  const mapY = (y: number) => padT + plotH - (y / yTop) * plotH;

  const curvePath =
    computed.canShowCurve && computed.curvePoints.length > 1
      ? computed.curvePoints
          .map(
            (pt, idx) =>
              `${idx === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(2)} ${mapY(pt.y).toFixed(2)}`,
          )
          .join(' ')
      : '';

  const labelStep = Math.max(1, Math.ceil(computed.bins.length / 10));

  return (
    <section
      className="card technique-output-card"
      aria-labelledby="output-histogram-h"
      data-testid="technique-output-HISTOGRAM"
    >
      <header className="technique-output-head">
        <div>
          <h3 id="output-histogram-h">Histogram (Metric Value)</h3>
          <p className="muted">
            การกระจายตัวของค่า Metric Value จากตารางรวบรวมปัญหา พร้อมเส้นโค้งการแจกแจงปกติ (ปรับความกว้างช่วงแบบทศนิยมได้)
          </p>
        </div>
        <span className="technique-badge">Histogram</span>
      </header>

      {/* Summary Stats (rounded to 3 decimals) */}
      <div className="technique-kpi-grid histogram-kpi-grid" data-testid="histogram-stats">
        <div className="technique-kpi-card" data-testid="histogram-n">
          <span className="technique-kpi-label">n (จำนวนข้อมูล)</span>
          <strong className="technique-kpi-value">{computed.n}</strong>
        </div>
        <div className="technique-kpi-card" data-testid="histogram-mean">
          <span className="technique-kpi-label">Mean (μ)</span>
          <strong className="technique-kpi-value">
            {computed.n > 0 ? formatEdge(computed.mean) : '—'}
          </strong>
        </div>
        <div className="technique-kpi-card" data-testid="histogram-sd">
          <span className="technique-kpi-label">SD (σ)</span>
          <strong className="technique-kpi-value">
            {computed.n >= 2 ? formatEdge(computed.sd) : '—'}
          </strong>
        </div>
        <div className="technique-kpi-card" data-testid="histogram-bin-width-stat">
          <span className="technique-kpi-label">Bin Width</span>
          <strong className="technique-kpi-value">
            {computed.n > 0 ? formatEdge(computed.effectiveBinWidth) : '—'}
          </strong>
        </div>
      </div>

      {/* Customizable Decimal Bin Controls */}
      {computed.n > 0 && (
        <div className="histogram-controls" data-testid="histogram-controls">
          <label className="histogram-control-field">
            <span>Bin Width (ความกว้างช่วง)</span>
            <input
              type="number"
              step="any"
              min="0.001"
              className="cell-input num"
              data-testid="histogram-bin-width"
              aria-label="Bin Width (ความกว้างช่วง)"
              placeholder={formatEdge(computed.autoBinWidth)}
              disabled={!flow.canEdit}
              value={widthDraft}
              onChange={(e) => {
                handleWidthChange(e.target.value);
              }}
            />
          </label>
          <label className="histogram-control-field">
            <span>Min (ค่าต่ำสุด)</span>
            <input
              type="number"
              step="any"
              className="cell-input num"
              data-testid="histogram-bin-min"
              aria-label="Min (ค่าต่ำสุด)"
              placeholder={formatEdge(computed.dataMin)}
              disabled={!flow.canEdit}
              value={minDraft}
              onChange={(e) => {
                handleMinChange(e.target.value);
              }}
            />
          </label>
          <label className="histogram-control-field">
            <span>Max (ค่าสูงสุด)</span>
            <input
              type="number"
              step="any"
              className="cell-input num"
              data-testid="histogram-bin-max"
              aria-label="Max (ค่าสูงสุด)"
              placeholder={formatEdge(computed.dataMax)}
              disabled={!flow.canEdit}
              value={maxDraft}
              onChange={(e) => {
                handleMaxChange(e.target.value);
              }}
            />
          </label>
          <div className="histogram-control-actions">
            <button
              type="button"
              className="btn btn-secondary"
              data-testid="histogram-reset"
              disabled={!flow.canEdit || !hasCustomSettings}
              onClick={handleReset}
            >
              รีเซ็ตเป็นค่าเริ่มต้น (Auto)
            </button>
          </div>
        </div>
      )}

      {computed.error && (
        <p className="banner banner-danger" role="alert" data-testid="histogram-error">
          {computed.error}
        </p>
      )}

      {computed.capped && !computed.error && (
        <p className="banner banner-warning" role="status" data-testid="histogram-cap-warning">
          จำนวนช่วงเกิน {MAX_HISTOGRAM_BINS} ช่วง ระบบปรับความกว้างช่วงเป็น {formatEdge(computed.effectiveBinWidth)} อัตโนมัติเพื่อให้แสดงผลได้ชัดเจน
        </p>
      )}

      {computed.n === 0 ? (
        <p className="hint" data-testid="histogram-empty">
          ยังไม่มีข้อมูลตัวเลขในคอลัมน์ Metric Value จากตารางรวบรวมปัญหา — กรุณากรอกค่า Metric Value ในหน้ารวบรวมปัญหาเพื่อแสดง Histogram
        </p>
      ) : computed.error ? null : (
        <div
          className="histogram-chart-wrap"
          data-testid="histogram-chart-wrap"
          onMouseLeave={() => {
            setHoveredBinIndex(null);
          }}
        >
          {!computed.canShowCurve && (
            <p className="hint" data-testid="histogram-curve-note">
              ข้อมูลไม่เพียงพอสำหรับเส้นโค้งการแจกแจง (ต้องมีข้อมูลอย่างน้อย 2 ค่าที่แตกต่างกัน)
            </p>
          )}

          <svg
            className="histogram-svg"
            viewBox={`0 0 ${String(svgW)} ${String(svgH)}`}
            role="img"
            aria-label="Histogram ของค่า Metric Value พร้อมเส้นโค้งการแจกแจงปกติ"
            data-testid="histogram-svg"
          >
            {/* Horizontal gridlines & Y-axis ticks */}
            {yTicks.map((tick) => {
              const y = mapY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    className={tick === 0 ? 'histogram-axis-line' : 'histogram-grid-line'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="histogram-tick-label"
                  >
                    {formatEdge(tick)}
                  </text>
                </g>
              );
            })}

            {/* Y-axis line */}
            <line
              x1={padL}
              x2={padL}
              y1={padT}
              y2={padT + plotH}
              className="histogram-axis-line"
            />

            {/* Histogram Bars (sleek capped width centered in each bin slot) */}
            {computed.bins.map((bin) => {
              const x1 = mapX(bin.start);
              const x2 = mapX(bin.end);
              const slotW = Math.max(1, x2 - x1);
              const barW = Math.min(54, Math.max(4, slotW * 0.62));
              const barX = x1 + (slotW - barW) / 2;
              const barH = (bin.count / yTop) * plotH;
              const y = padT + plotH - barH;
              const intervalNotation = bin.isLast
                ? `[${formatEdge(bin.start)}, ${formatEdge(bin.end)}]`
                : `[${formatEdge(bin.start)}, ${formatEdge(bin.end)})`;

              return (
                <g
                  key={bin.index}
                  data-testid={`histogram-bar-${String(bin.index)}`}
                  data-count={String(bin.count)}
                  data-range={bin.label}
                  onMouseEnter={() => {
                    setHoveredBinIndex(bin.index);
                  }}
                >
                  <rect
                    x={barX}
                    y={y}
                    width={barW}
                    height={Math.max(0, barH)}
                    rx={3}
                    className={`histogram-bar-rect${hoveredBinIndex === bin.index ? ' histogram-bar-rect-active' : ''}`}
                  >
                    <title>{`${intervalNotation}: ${String(bin.count)} Problem`}</title>
                  </rect>
                  {bin.count > 0 && computed.bins.length <= 25 && (
                    <text
                      x={x1 + slotW / 2}
                      y={Math.max(14, y - 7)}
                      textAnchor="middle"
                      className="histogram-bar-count"
                    >
                      {bin.count}
                    </text>
                  )}
                  {(bin.index % labelStep === 0 || bin.isLast) && (
                    <text
                      x={x1 + slotW / 2}
                      y={padT + plotH + 18}
                      textAnchor="middle"
                      className="histogram-tick-label"
                    >
                      {bin.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Scaled Normal Density Curve Overlay */}
            {curvePath && (
              <path
                d={curvePath}
                fill="none"
                strokeDasharray="6 4"
                strokeWidth="2.5"
                className="histogram-curve-path"
                data-testid="histogram-normal-curve"
              />
            )}

            {/* Axis Titles */}
            <text
              x={padL + plotW / 2}
              y={svgH - 10}
              textAnchor="middle"
              className="histogram-axis-title"
            >
              Value
            </text>
            <text
              x={16}
              y={padT + plotH / 2}
              textAnchor="middle"
              transform={`rotate(-90 16 ${String(padT + plotH / 2)})`}
              className="histogram-axis-title"
            >
              Count
            </text>
          </svg>

          {/* Rich Scrollable Hover Popover for Hovered Bin */}
          {hoveredBin && (
            <div
              className="histogram-tooltip"
              role="region"
              aria-label={`รายละเอียดปัญหาในช่วง ${hoveredBin.label}`}
              data-testid="histogram-bin-tooltip"
            >
              <div className="histogram-tooltip-head">
                <strong>
                  ช่วง {hoveredBin.isLast ? `[${formatEdge(hoveredBin.start)}, ${formatEdge(hoveredBin.end)}]` : `[${formatEdge(hoveredBin.start)}, ${formatEdge(hoveredBin.end)})`}
                </strong>
                <span className="pill pill-system">
                  {hoveredBin.count} Problem{hoveredBin.count === 1 ? '' : 's'}
                </span>
              </div>
              {hoveredBin.items.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  ไม่มีรายการปัญหาในช่วงนี้
                </p>
              ) : (
                <div className="histogram-tooltip-list">
                  {hoveredBin.items.map((item) => (
                    <div key={item.id} className="histogram-tooltip-item">
                      <div className="histogram-tooltip-row">
                        <span className="histogram-tooltip-key">Problem Name:</span>
                        <strong>{item.name}</strong>
                      </div>
                      <div className="histogram-tooltip-meta">
                        <span>
                          <strong>Category:</strong> {item.category}
                        </span>
                        <span>
                          <strong>Metric Value:</strong> {item.metricValue.toFixed(3)}
                        </span>
                        <span>
                          <strong>Project:</strong> {item.projectCode}
                        </span>
                      </div>
                      <div className="histogram-tooltip-desc">
                        <strong>Description:</strong> {item.description}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Legend */}
          <div className="histogram-legend" data-testid="histogram-legend">
            <span className="histogram-legend-item">
              <span className="histogram-swatch histogram-swatch-bar" aria-hidden="true" />
              จำนวน Problem ต่อช่วง (Count per bin)
            </span>
            <span className="histogram-legend-item">
              <span className="histogram-swatch-line" aria-hidden="true" />
              เส้นโค้งการแจกแจงปกติ (Normal density, scaled to counts)
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
