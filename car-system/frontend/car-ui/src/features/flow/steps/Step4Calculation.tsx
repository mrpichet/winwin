import { useEffect, useState, type ComponentType } from 'react';
import { saveCalculation } from '../../../api/flowApi';
import type { FlowDetail } from '../../../api/flowTypes';
import { useToast } from '../../../app/toast';
import { formatNumber } from '../../../lib/format';
import {
  formatSelectedTechniques,
  getTechniqueOption,
  loadSelectedTechniques,
  type AnalysisTechnique,
} from '../analysisTechniques';
import { validateWeights } from '../flowValidation';
import { StepErrors, StepNav, toNumber, useStepSave, type StepProps } from '../stepKit';
import { groupFrequency } from './Step3Grouping';
import { FmeaOutput } from './step4/FmeaOutput';
import { HistogramOutput } from './step4/HistogramOutput';
import { ParetoOutput } from './step4/ParetoOutput';
import { PickChartOutput } from './step4/PickChartOutput';
import { loadFmeaScores, loadPrimaryTechnique, savePrimaryTechnique } from './step4/step4Storage';
import type { PreviewScoreRow, TechniqueOutputProps } from './step4/types';

const TECHNIQUE_OUTPUT_COMPONENTS: Record<AnalysisTechnique, ComponentType<TechniqueOutputProps>> = {
  PICK_CHART: PickChartOutput,
  FMEA: FmeaOutput,
  HISTOGRAM: HistogramOutput,
  PARETO: ParetoOutput,
};

/**
 * คะแนนของหมวดในฟอร์ม (ความถี่ × น้ำหนัก) เรียงจากมากไปน้อย — ใช้แสดงตัวอย่างก่อนกดคำนวณ.
 * @param flow flow
 * @param weights น้ำหนักในฟอร์ม
 * @returns แถวคะแนน
 */
export function previewScores(flow: FlowDetail, weights: Record<string, string>): PreviewScoreRow[] {
  return flow.groups
    .map((g) => {
      const frequency = groupFrequency(g, flow.problems);
      const weight = toNumber(weights[g.id] ?? '');
      return { id: g.id, name: g.name, frequency, weight, score: Number.isFinite(weight) ? frequency * weight : Number.NaN };
    })
    .sort((a, b) => (Number.isNaN(b.score) ? -1 : b.score) - (Number.isNaN(a.score) ? -1 : a.score));
}

export interface Step4CalculationProps extends StepProps {
  selectedTechniques?: readonly AnalysisTechnique[];
  primaryTechnique?: AnalysisTechnique | null;
  onPrimaryTechniqueChange?: (tech: AnalysisTechnique | null) => void;
  onEditTechniques?: () => void;
}

/**
 * ขั้นที่ 4: น้ำหนัก → คำนวณผลวิเคราะห์ (ปุ่มคำนวณอยู่มุมขวาบน) และเลือกผลลัพธ์หลัก 1 เทคนิคก่อนไปขั้นที่ 5.
 * @param props ข้อมูลขั้นและรายการเทคนิคที่เลือก
 * @returns JSX
 */
export function Step4Calculation({
  flow,
  selectedTechniques: propSelectedTechniques,
  primaryTechnique: propPrimaryTechnique,
  onPrimaryTechniqueChange,
  onEditTechniques,
  onSaved,
  onNext,
  onBack,
}: Step4CalculationProps) {
  const selectedTechniques = propSelectedTechniques ?? loadSelectedTechniques(flow.id);
  const [localPrimary, setLocalPrimary] = useState<AnalysisTechnique | null>(() => {
    const initial = propPrimaryTechnique ?? loadPrimaryTechnique(flow.id);
    return initial && selectedTechniques.includes(initial) ? initial : null;
  });
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const activePrimary: AnalysisTechnique | null = (() => {
    const candidate = propPrimaryTechnique !== undefined ? propPrimaryTechnique : localPrimary;
    return candidate && selectedTechniques.includes(candidate) ? candidate : null;
  })();

  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(flow.groups.map((g) => [g.id, flow.weights[g.id] === undefined ? '' : String(flow.weights[g.id])])),
  );
  const { busy, errors, run } = useStepSave();
  const toast = useToast();
  const rows = previewScores(flow, weights);
  const numeric = Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, toNumber(v)]));
  const dirty = flow.groups.some((g) => numeric[g.id] !== flow.weights[g.id]);
  const analysis = flow.completedStep >= 4 && !dirty ? flow.analysis : null;

  useEffect(() => {
    if (!selectionError) return;
    const timer = window.setTimeout(() => {
      setSelectionError(null);
    }, 5000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [selectionError]);

  const showStep4Error = (message: string) => {
    setSelectionError(message);
    toast.show(message, 'error', 5000);
  };

  const choosePrimary = (techId: AnalysisTechnique) => {
    setLocalPrimary(techId);
    setSelectionError(null);
    savePrimaryTechnique(flow.id, techId);
    onPrimaryTechniqueChange?.(techId);
  };

  const calculate = async () => {
    const saved = await run(validateWeights(flow.groups, numeric), () =>
      saveCalculation(flow.id, flow.version, 'PARETO', flow.alpha, numeric),
    );
    if (saved) onSaved(saved, false);
  };

  const handleContinue = () => {
    if (!analysis) {
      showStep4Error('กรุณากดปุ่ม “คำนวณ” ด้านบนก่อนไปขั้นถัดไป');
      return;
    }
    if (!activePrimary) {
      showStep4Error('กรุณาเลือกผลลัพธ์จากเทคนิค 1 รายการเพื่อใช้ส่งต่อไปขั้นที่ 5');
      return;
    }
    if (activePrimary === 'FMEA') {
      const fmeaScores = loadFmeaScores(flow.id);
      const incomplete = rows.filter((r) => {
        const entry = fmeaScores[r.id];
        return !entry || entry.severity === null || entry.occurrence === null || entry.detection === null;
      });
      if (incomplete.length > 0) {
        showStep4Error(
          `กรุณากรอกค่า Severity (S), Occurrence (O) และ Detection (D) ในตาราง FMEA ให้ครบทุกหมวดก่อนไปขั้นถัดไป)`,
        );
        return;
      }
    }
    savePrimaryTechnique(flow.id, activePrimary);
    onPrimaryTechniqueChange?.(activePrimary);
    setSelectionError(null);
    onNext();
  };

  return (
    <section className="flow-step" aria-labelledby="step4-h" data-testid="step4">
      <div className="section-head">
        <div>
          <h2 id="step4-h">ขั้นที่ 4: คำนวณและวิเคราะห์</h2>
          <p className="muted" data-testid="selected-techniques-summary">
            เทคนิคที่เลือกจากขั้นที่ 1: <strong>{formatSelectedTechniques(selectedTechniques)}</strong>
          </p>
        </div>
        <div className="button-row" data-testid="step4-top-actions">
          {onEditTechniques && flow.canEdit && (
            <button type="button" className="btn btn-secondary" data-testid="change-techniques" onClick={onEditTechniques}>
              เปลี่ยนเทคนิค (ขั้นที่ 1)
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            data-testid="step4-calculate"
            disabled={busy || !flow.canEdit}
            aria-busy={busy || undefined}
            onClick={() => {
              void calculate();
            }}
          >
            {busy ? 'กำลังคำนวณ…' : analysis ? 'คำนวณใหม่' : 'คำนวณ'}
          </button>
        </div>
      </div>

      <StepErrors errors={errors} keys={['technique', 'alpha', 'step']} />

      <fieldset disabled={!flow.canEdit} className="stack">
        <div className="table-wrap">
          <table className="table table-compact score-table" data-testid="score-table">
            <caption>Score = ความถี่ × น้ำหนัก (เรียงจากมากไปน้อย)</caption>
            <thead>
              <tr>
                <th scope="col">หมวด</th>
                <th scope="col" className="num">ความถี่</th>
                <th scope="col" className="num">น้ำหนัก (1–10)</th>
                <th scope="col" className="num">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td className="num">{r.frequency}</td>
                  <td className="num">
                    <input
                      className="cell-input num"
                      type="number"
                      min={1}
                      max={10}
                      step={0.5}
                      data-testid={`weight-${r.id}`}
                      aria-label={`น้ำหนักของหมวด ${r.name}`}
                      aria-invalid={errors[`weights.${r.id}`] ? true : undefined}
                      value={weights[r.id] ?? ''}
                      onChange={(e) => {
                        setWeights((w) => ({ ...w, [r.id]: e.target.value }));
                      }}
                    />
                    {errors[`weights.${r.id}`] && <small className="error-text">{errors[`weights.${r.id}`]}</small>}
                  </td>
                  <td className="num">{formatNumber(r.score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      {dirty && flow.completedStep >= 4 && (
        <p className="banner banner-warning">มีการเปลี่ยนแปลง — กดปุ่ม “คำนวณ” มุมขวาบนเพื่อดูผลล่าสุด</p>
      )}

      <div className="primary-result-hint" role="note" data-testid="primary-result-hint">
        <span>
          เลือกผลลัพธ์หลัก <strong>1 เทคนิค</strong> ด้านล่างเพื่อใช้ส่งต่อไปยังขั้นที่ 5:{' '}
          <strong>{activePrimary ? getTechniqueOption(activePrimary).label : 'ยังไม่ได้เลือก'}</strong>
        </span>
      </div>

      {selectionError && (
        <p className="banner banner-danger" role="alert" data-testid="primary-technique-error">
          {selectionError}
        </p>
      )}

      <div className="stack technique-outputs" data-testid="technique-outputs">
        {selectedTechniques.map((techId) => {
          const OutputComponent = TECHNIQUE_OUTPUT_COMPONENTS[techId];
          const isSelected = activePrimary === techId;
          const option = getTechniqueOption(techId);
          return (
            <div
              key={techId}
              className={`technique-selectable-wrap${isSelected ? ' technique-selectable-selected' : ''}`}
              data-testid={`technique-selectable-${techId}`}
              data-selected={isSelected ? 'true' : 'false'}
            >
              <label className="technique-select-bar">
                <input
                  type="radio"
                  name="primary-technique-result"
                  data-testid={`choose-primary-${techId}`}
                  checked={isSelected}
                  disabled={!flow.canEdit}
                  onChange={() => {
                    choosePrimary(techId);
                  }}
                />
                <span>
                  ใช้ผลลัพธ์จากเทคนิค <strong>{option.label}</strong> เป็นหลักสำหรับขั้นที่ 5
                </span>
                {isSelected && <span className="pill pill-system">เลือกใช้งานแล้ว</span>}
              </label>
              <OutputComponent flow={flow} scores={rows} analysis={analysis} />
            </div>
          );
        })}
      </div>

      <StepNav
        step={4}
        busy={busy}
        canEdit={flow.canEdit}
        onBack={onBack}
        primaryLabel="ไปขั้นถัดไป"
        onPrimary={handleContinue}
      />
    </section>
  );
}
