import { useMemo, useState } from 'react';
import type { ParetoAnalysis } from '../../../../api/flowTypes';
import { ScoreParetoChart } from '../../../../components/charts/ScoreParetoChart';
import {
  DEFAULT_PARETO_THRESHOLD,
  loadParetoThreshold,
  saveParetoThreshold,
} from './step4Storage';
import type { TechniqueOutputProps } from './types';

/**
 * คำนวณกลุ่ม Vital Few ใหม่แบบไดนามิกตามเกณฑ์ Pareto XX/XX ที่ผู้ใช้กำหนด (1–99%).
 * กติกาเดียวกับ backend ParetoCalculator: รายการที่ร้อยละสะสมก่อนหน้ายังน้อยกว่า threshold
 * (รวมรายการแรกที่ทำให้สะสมแตะหรือข้าม threshold) ถือเป็น Vital Few.
 */
export function recalculateParetoWithThreshold(
  pareto: ParetoAnalysis,
  threshold: number,
): ParetoAnalysis {
  const clamped = Math.max(1, Math.min(99, Math.round(threshold)));
  let prevCumulative = 0;
  const points = pareto.points.map((pt, idx) => {
    const vitalFew = idx === 0 || prevCumulative < clamped;
    prevCumulative = pt.cumulativePercent;
    return { ...pt, vitalFew };
  });
  return {
    ...pareto,
    threshold: clamped,
    points,
  };
}

export function buildLiveParetoFromScores(
  scores: TechniqueOutputProps['scores'],
  threshold: number,
): ParetoAnalysis | null {
  const valid = scores.filter((s) => Number.isFinite(s.score) && s.score > 0);
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const totalScore = sorted.reduce((sum, r) => sum + r.score, 0);
  if (totalScore <= 0) return null;

  const clamped = Math.max(1, Math.min(99, Math.round(threshold)));
  let running = 0;
  let prevCumulative = 0;
  const points = sorted.map((r, idx) => {
    const percent = Math.round((r.score / totalScore) * 10000) / 100;
    running += r.score;
    const cumulativePercent = Math.min(100, Math.round((running / totalScore) * 10000) / 100);
    const vitalFew = idx === 0 || prevCumulative < clamped;
    prevCumulative = cumulativePercent;
    return {
      groupId: r.id,
      name: r.name,
      frequency: r.frequency,
      weight: r.weight,
      score: Math.round(r.score * 1000) / 1000,
      percent,
      cumulativePercent,
      vitalFew,
    };
  });

  return {
    points,
    totalScore: Math.round(totalScore * 1000) / 1000,
    threshold: clamped,
    message: null,
  };
}

/**
 * ส่วนแสดงผลเทคนิค Pareto Chart พร้อมตัวปรับเกณฑ์สัดส่วน XX/XX แบบไดนามิก (ค่าเริ่มต้น 80/20).
 */
export function ParetoOutput({ flow, scores, analysis }: TechniqueOutputProps) {
  const [threshold, setThreshold] = useState<number>(() => loadParetoThreshold(flow.id));
  const [inputText, setInputText] = useState<string>(() => String(loadParetoThreshold(flow.id)));

  const complement = 100 - threshold;

  const updateThreshold = (raw: string) => {
    setInputText(raw);
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 99) {
      setThreshold(parsed);
      saveParetoThreshold(flow.id, parsed);
    }
  };

  const handleBlur = () => {
    const parsed = Number(inputText);
    const next = Number.isFinite(parsed)
      ? Math.max(1, Math.min(99, Math.round(parsed)))
      : DEFAULT_PARETO_THRESHOLD;
    setThreshold(next);
    setInputText(String(next));
    saveParetoThreshold(flow.id, next);
  };

  const effectivePareto = useMemo(() => {
    if (analysis?.pareto) {
      return recalculateParetoWithThreshold(analysis.pareto, threshold);
    }
    return buildLiveParetoFromScores(scores, threshold);
  }, [analysis?.pareto, scores, threshold]);

  const vitalNames = useMemo(
    () =>
      effectivePareto
        ? effectivePareto.points.filter((p) => p.vitalFew).map((p) => p.name)
        : [],
    [effectivePareto],
  );

  return (
    <section className="card technique-output-card" aria-labelledby="output-pareto-h" data-testid="technique-output-PARETO">
      <header className="technique-output-head">
        <div>
          <h3 id="output-pareto-h">Pareto</h3>
          <p className="muted" data-testid="pareto-ratio-summary">
            Pareto Chart ({threshold}/{complement} Vital Few) จาก Score = ความถี่ × น้ำหนัก
          </p>
        </div>
        <div className="button-row" style={{ alignItems: 'center' }}>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--font-size-sm)' }}
          >
            <span>เกณฑ์ Pareto:</span>
            <input
              type="number"
              min={1}
              max={99}
              step={1}
              className="num"
              style={{ width: '4.25rem', padding: '0.25rem 0.4rem' }}
              aria-label="เกณฑ์ Pareto (1–99%)"
              data-testid="pareto-threshold-input"
              disabled={!flow.canEdit}
              value={inputText}
              onChange={(e) => {
                updateThreshold(e.target.value);
              }}
              onBlur={handleBlur}
            />
            <strong data-testid="pareto-ratio-display">
              {threshold}/{complement}
            </strong>
          </label>
          <span className="technique-badge">Pareto</span>
        </div>
      </header>
      {effectivePareto ? (
        <div className="stack" data-testid="pareto-result">
          <ScoreParetoChart pareto={effectivePareto} />
          <p className="banner" data-testid="recommendation">
            <strong>ผลแนะนำ ({threshold}/{complement}): </strong>
            {vitalNames.length > 0
              ? `กลุ่ม Vital Few (${String(vitalNames.length)} หมวดที่สะสมถึง ${String(threshold)}%): ${vitalNames.join(', ')}`
              : (analysis?.recommendationReason ?? '')}
          </p>
        </div>
      ) : (
        <p className="hint" data-testid="pareto-pending">
          กดปุ่ม “คำนวณ” ด้านบนเพื่อสร้างกราฟ Pareto และดูกลุ่ม Vital Few ({threshold}/{complement})
        </p>
      )}
    </section>
  );
}
