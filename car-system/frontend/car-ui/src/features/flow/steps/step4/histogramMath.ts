import type { FlowProblem } from '../../../../api/flowTypes';

export const MAX_HISTOGRAM_BINS = 100;

export interface HistogramProblemItem {
  id: string;
  name: string;
  category: string;
  metricValue: number;
  projectCode: string;
  description: string;
}

export interface HistogramBin {
  index: number;
  start: number;
  end: number;
  count: number;
  isLast: boolean;
  label: string;
  items: HistogramProblemItem[];
}

export interface CurvePoint {
  x: number;
  y: number;
}

export interface HistogramComputation {
  values: number[];
  n: number;
  mean: number;
  sd: number;
  dataMin: number;
  dataMax: number;
  autoBinWidth: number;
  effectiveBinWidth: number;
  rangeMin: number;
  rangeMax: number;
  bins: HistogramBin[];
  curvePoints: CurvePoint[];
  canShowCurve: boolean;
  maxCount: number;
  maxY: number;
  capped: boolean;
  error: string | null;
}

/**
 * ปัดเศษทศนิยมไม่เกิน 3 ตำแหน่งเพื่อป้องกันความคลาดเคลื่อนของ IEEE-754 floating point.
 */
export function round3(n: number): number {
  const rounded = Math.round((n + Number.EPSILON) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * แปลงตัวเลขขอบช่วงเป็นข้อความทศนิยมสูงสุด 3 ตำแหน่ง (ตัดเลข 0 ท้ายที่ไม่จำเป็น).
 */
export function formatEdge(n: number): string {
  return String(round3(n));
}

/**
 * ดึงรายการปัญหาที่มีค่า metric value เป็นตัวเลข (ข้ามค่าว่าง/null/ไม่ใช่ตัวเลข).
 */
export function extractMetricItems(problems: readonly FlowProblem[]): HistogramProblemItem[] {
  const items: HistogramProblemItem[] = [];
  for (const p of problems) {
    if (p.metricValue === null || p.metricValue === undefined) continue;
    if (typeof p.metricValue === 'string' && p.metricValue.trim() === '') continue;
    const n = Number(p.metricValue);
    if (Number.isFinite(n)) {
      items.push({
        id: p.id,
        name: p.name.trim() || '—',
        category: p.category.trim() || '—',
        metricValue: n,
        projectCode: (p.projectId ?? p.projectCode).trim() || '—',
        description: (p.description ?? '').trim() || '—',
      });
    }
  }
  return items;
}

/**
 * ดึงค่าตัวเลขที่ถูกต้องจากคอลัมน์ metric value ของตารางรวบรวมปัญหา (ข้ามค่าว่าง/null/ไม่ใช่ตัวเลข).
 */
export function extractMetricValues(problems: readonly FlowProblem[]): number[] {
  return extractMetricItems(problems).map((item) => item.metricValue);
}

/**
 * คำนวณความกว้างช่วงตั้งต้นด้วยกฎ Sturges (ปัดทศนิยมสูงสุด 3 ตำแหน่ง).
 */
export function computeAutoBinWidth(values: readonly number[]): number {
  if (values.length <= 1) return 1;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  if (span <= 0) return 1;
  const targetBins = Math.max(2, Math.min(20, Math.ceil(Math.log2(values.length) + 1)));
  return Math.max(0.001, round3(span / targetBins));
}

/**
 * คำนวณ Histogram bins, ค่าสถิติ (n, mean, sample SD) และเส้นโค้ง Normal density ที่ปรับสเกลเป็น Count.
 */
export function computeHistogram(
  values: readonly number[],
  options: {
    binWidth: number | null;
    binMin: number | null;
    binMax: number | null;
    items?: readonly HistogramProblemItem[];
  },
): HistogramComputation {
  const n = values.length;
  if (n === 0) {
    return {
      values: [],
      n: 0,
      mean: 0,
      sd: 0,
      dataMin: 0,
      dataMax: 0,
      autoBinWidth: 1,
      effectiveBinWidth: 1,
      rangeMin: 0,
      rangeMax: 0,
      bins: [],
      curvePoints: [],
      canShowCurve: false,
      maxCount: 0,
      maxY: 1,
      capped: false,
      error: null,
    };
  }

  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const mean = values.reduce((sum, v) => sum + v, 0) / n;
  const variance =
    n >= 2 ? values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const autoBinWidth = computeAutoBinWidth(values);

  const requestedWidth = options.binWidth ?? autoBinWidth;
  const rangeMin = options.binMin ?? dataMin;
  const rangeMax = options.binMax ?? dataMax;

  if (!Number.isFinite(requestedWidth) || requestedWidth <= 0) {
    return {
      values: [...values],
      n,
      mean,
      sd,
      dataMin,
      dataMax,
      autoBinWidth,
      effectiveBinWidth: autoBinWidth,
      rangeMin,
      rangeMax,
      bins: [],
      curvePoints: [],
      canShowCurve: false,
      maxCount: 0,
      maxY: 1,
      capped: false,
      error: 'Bin Width ต้องมากกว่า 0',
    };
  }

  if (rangeMax < rangeMin) {
    return {
      values: [...values],
      n,
      mean,
      sd,
      dataMin,
      dataMax,
      autoBinWidth,
      effectiveBinWidth: requestedWidth,
      rangeMin,
      rangeMax,
      bins: [],
      curvePoints: [],
      canShowCurve: false,
      maxCount: 0,
      maxY: 1,
      capped: false,
      error: 'ค่าสูงสุด (Max) ต้องไม่น้อยกว่าค่าต่ำสุด (Min)',
    };
  }

  const span = rangeMax - rangeMin;
  let effectiveBinWidth = requestedWidth;
  let binCount = span === 0 ? 1 : Math.max(1, Math.ceil(span / effectiveBinWidth - 1e-9));
  let capped = false;

  if (binCount > MAX_HISTOGRAM_BINS) {
    capped = true;
    binCount = MAX_HISTOGRAM_BINS;
    effectiveBinWidth = Math.max(0.001, round3(span / MAX_HISTOGRAM_BINS));
  }

  const bins: HistogramBin[] = [];
  for (let i = 0; i < binCount; i += 1) {
    const start = round3(rangeMin + i * effectiveBinWidth);
    const end = round3(rangeMin + (i + 1) * effectiveBinWidth);
    const isLast = i === binCount - 1;
    bins.push({
      index: i,
      start,
      end,
      count: 0,
      isLast,
      label: `${formatEdge(start)}–${formatEdge(end)}`,
      items: [],
    });
  }

  const firstEdge = bins[0]?.start ?? rangeMin;
  const lastEdge = bins[bins.length - 1]?.end ?? rangeMax;
  const eps = 1e-9;

  const sourceItems: readonly HistogramProblemItem[] =
    options.items ??
    values.map((v, idx) => ({
      id: `v-${String(idx)}`,
      name: '—',
      category: '—',
      metricValue: v,
      projectCode: '—',
      description: '—',
    }));

  for (const item of sourceItems) {
    const v = item.metricValue;
    if (v < firstEdge - eps || v > lastEdge + eps) continue;
    let idx = Math.floor((v - firstEdge + eps) / effectiveBinWidth);
    if (idx < 0) idx = 0;
    if (idx >= bins.length) idx = bins.length - 1;
    // ตรวจสอบเงื่อนไขช่วง [start, end) และช่วงสุดท้าย [start, end]
    while (idx > 0) {
      const current = bins[idx];
      if (!current || v >= current.start - eps) break;
      idx -= 1;
    }
    while (idx < bins.length - 1) {
      const current = bins[idx];
      if (!current || v < current.end - eps) break;
      idx += 1;
    }
    const target = bins[idx];
    if (target) {
      target.count += 1;
      target.items.push(item);
    }
  }

  const maxCount = Math.max(0, ...bins.map((b) => b.count));
  const canShowCurve = n >= 2 && sd > 0;
  const curvePoints: CurvePoint[] = [];
  let maxCurveY = 0;

  if (canShowCurve && bins.length > 0) {
    const xStart = firstEdge;
    const xEnd = lastEdge;
    const steps = 120;
    const coeff = (n * effectiveBinWidth) / (sd * Math.sqrt(2 * Math.PI));
    const denom = 2 * sd * sd;
    for (let i = 0; i <= steps; i += 1) {
      const x = xStart + ((xEnd - xStart) * i) / steps;
      const y = coeff * Math.exp(-((x - mean) ** 2) / denom);
      curvePoints.push({ x, y });
      if (y > maxCurveY) maxCurveY = y;
    }
  }

  const maxY = Math.max(1, maxCount, maxCurveY);

  return {
    values: [...values],
    n,
    mean,
    sd,
    dataMin,
    dataMax,
    autoBinWidth,
    effectiveBinWidth,
    rangeMin: firstEdge,
    rangeMax: lastEdge,
    bins,
    curvePoints,
    canShowCurve,
    maxCount,
    maxY,
    capped,
    error: null,
  };
}
