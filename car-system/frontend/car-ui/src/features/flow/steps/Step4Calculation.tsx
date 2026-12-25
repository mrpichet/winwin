import { useEffect, useRef, useState, type ComponentType } from 'react';
import { saveCalculation, saveSelection } from '../../../api/flowApi';
import { formatCarCode, type FlowDetail } from '../../../api/flowTypes';
import { useToast } from '../../../app/toast';
import {
  formatSelectedTechniques,
  getTechniqueOption,
  loadSelectedTechniques,
  MANDATORY_ANALYSIS_TECHNIQUE,
  normalizeSelectedTechniques,
  type AnalysisTechnique,
} from '../analysisTechniques';
import { hasErrors, validateWeights } from '../flowValidation';
import { StepErrors, StepNav, toNumber, useStepSave, type StepProps } from '../stepKit';
import { useAutoSave } from '../useAutoSave';
import { groupFrequency } from './Step3Grouping';
import { FmeaOutput } from './step4/FmeaOutput';
import { HistogramOutput } from './step4/HistogramOutput';
import { ParetoOutput } from './step4/ParetoOutput';
import { PickChartOutput } from './step4/PickChartOutput';
import {
  loadFmeaScores,
  loadPrimaryTechnique,
  savePrimaryTechnique,
  scaleFrequencyToOccurrence,
} from './step4/step4Storage';
import { subscribeWorkspaceChanged } from '../workspaceSyncBus';
import type { PreviewScoreRow, TechniqueOutputProps } from './step4/types';
import { CarInformationSection } from './step6/CarInformationSection';
import { loadCarInformation, saveCarInformation, type CarInformationState } from './step6/step6Storage';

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
  onAutoSaved,
  onNext,
  onBack,
}: Step4CalculationProps) {
  const selectedTechniques = normalizeSelectedTechniques(propSelectedTechniques ?? loadSelectedTechniques(flow.id));
  const selectableTechniques = selectedTechniques.filter((t) => t !== MANDATORY_ANALYSIS_TECHNIQUE);
  const [localPrimary, setLocalPrimary] = useState<AnalysisTechnique | null>(() => {
    const initial = propPrimaryTechnique ?? loadPrimaryTechnique(flow.id);
    return initial && selectableTechniques.includes(initial) ? initial : null;
  });
  const [fmeaError, setFmeaError] = useState<string | null>(null);
  const toast = useToast();

  const activePrimary: AnalysisTechnique | null = (() => {
    const candidate = propPrimaryTechnique !== undefined ? propPrimaryTechnique : localPrimary;
    return candidate && selectableTechniques.includes(candidate) ? candidate : null;
  })();

  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(flow.groups.map((g) => [g.id, flow.weights[g.id] === undefined ? '' : String(flow.weights[g.id])])),
  );
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [carInfo, setCarInfo] = useState<CarInformationState>(() => loadCarInformation(flow));
  const versionRef = useRef(flow.version);
  useEffect(() => {
    versionRef.current = flow.version;
  }, [flow.version]);
  const { busy, errors, run } = useStepSave();

  const autoSave = useAutoSave<Record<string, string>>({
    enabled: flow.canEdit,
    debounceMs: 650,
    onSave: async (nextWeights) => {
      const numMap = Object.fromEntries(Object.entries(nextWeights).map(([k, v]) => [k, toNumber(v)]));
      if (hasErrors(validateWeights(flow.groups, numMap))) return;
      const saved = await saveCalculation(flow.id, versionRef.current, 'PARETO', flow.alpha, numMap);
      versionRef.current = saved.version;
      onAutoSaved?.(saved);
    },
  });

  const updateCarInfo = (next: CarInformationState) => {
    setCarInfo(next);
    saveCarInformation(flow.id, next);
  };
  const rows = previewScores(flow, weights);
  const numeric = Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, toNumber(v)]));
  const dirty = flow.groups.some((g) => numeric[g.id] !== flow.weights[g.id]);
  const analysis = flow.completedStep >= 4 && !dirty ? flow.analysis : null;

  const clearScoreDraft = (groupId: string) => {
    setScoreDrafts((prev) =>
      groupId in prev
        ? Object.fromEntries(Object.entries(prev).filter(([key]) => key !== groupId))
        : prev,
    );
  };

  const handleWeightChange = (groupId: string, raw: string) => {
    setWeights((w) => {
      const next = { ...w, [groupId]: raw };
      autoSave.scheduleDebounced(next);
      return next;
    });
    clearScoreDraft(groupId);
  };

  const handleScoreChange = (groupId: string, frequency: number, raw: string) => {
    setScoreDrafts((prev) => ({ ...prev, [groupId]: raw }));
    const trimmed = raw.trim();
    if (!trimmed) {
      setWeights((w) => ({ ...w, [groupId]: '' }));
      return;
    }
    const parsedScore = Number(trimmed);
    if (Number.isFinite(parsedScore) && frequency > 0) {
      const derivedWeight = Math.round((parsedScore / frequency) * 1000) / 1000;
      setWeights((w) => {
        const next = { ...w, [groupId]: String(derivedWeight) };
        autoSave.scheduleDebounced(next);
        return next;
      });
    }
  };

  const choosePrimary = (techId: AnalysisTechnique | null) => {
    setLocalPrimary(techId);
    savePrimaryTechnique(flow.id, techId);
    onPrimaryTechniqueChange?.(techId);
  };

  const calculate = async () => {
    await autoSave.flush();
    const saved = await run(validateWeights(flow.groups, numeric), () =>
      saveCalculation(flow.id, versionRef.current, 'PARETO', flow.alpha, numeric),
    );
    if (saved) {
      versionRef.current = saved.version;
      onSaved(saved, false);
    }
  };

  const handleBack = async () => {
    await autoSave.flush();
    onBack();
  };

  useEffect(() => {
    return subscribeWorkspaceChanged((changedFlowId) => {
      if (changedFlowId === flow.id) {
        setFmeaError(null);
      }
    });
  }, [flow.id]);

  useEffect(() => {
    if (!fmeaError) return;
    const timer = window.setTimeout(() => {
      setFmeaError(null);
    }, 5000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [fmeaError]);

  const validateFmeaSoe = (): string | null => {
    if (rows.length === 0) return null;
    const fmeaScores = loadFmeaScores(flow.id);
    const maxFreq = Math.max(1, ...rows.map((r) => r.frequency));
    const missingDetails: string[] = [];

    for (const row of rows) {
      const entry = fmeaScores[row.id];
      const s = entry?.severity ?? null;
      const o = entry ? entry.occurrence : scaleFrequencyToOccurrence(row.frequency, maxFreq);
      const e = entry?.detection ?? null;
      const missingFields: string[] = [];
      if (s === null) missingFields.push('S');
      if (o === null) missingFields.push('O');
      if (e === null) missingFields.push('E');
      if (missingFields.length > 0) {
        missingDetails.push(`${row.name} (ขาด ${missingFields.join(', ')})`);
      }
    }

    if (missingDetails.length === 0) return null;
    return `กรุณากรอกคะแนน FMEA (S, O, E) ให้ครบทุกหมวดก่อนไปขั้นตอนต่อไป: ${missingDetails.join(', ')}`;
  };

  const handleContinue = async () => {
    const soeError = validateFmeaSoe();
    if (soeError) {
      setFmeaError(soeError);
      toast.show(soeError, 'error', 5000);
      return;
    }
    setFmeaError(null);

    await autoSave.flush();
    // กรณีไม่ได้เลือกผลลัพธ์จาก 3 เทคนิคเสริม (Pareto / Histogram / PICK Chart) → ข้ามขั้นตอนที่ 1.4 ไปขั้นตอนที่ 2 ทันที
    if (!activePrimary) {
      const saved = await run(validateWeights(flow.groups, numeric), async () => {
        let current = flow;
        if (dirty || current.completedStep < 4) {
          current = await saveCalculation(current.id, versionRef.current, 'PARETO', current.alpha, numeric);
          versionRef.current = current.version;
        }
        if (current.completedStep < 5) {
          const allGroupIds = current.groups.map((g) => g.id);
          const recommended = current.analysis?.recommendedGroupId ?? null;
          const follows = allGroupIds.length === 1 && allGroupIds[0] === recommended;
          current = await saveSelection(
            current.id,
            versionRef.current,
            allGroupIds,
            follows ? null : 'ใช้ผลจาก FMEA โดยตรง (ข้ามขั้นตอนที่ 1.4)',
          );
          versionRef.current = current.version;
        }
        return current;
      });
      if (!saved) return;
      savePrimaryTechnique(saved.id, null);
      onPrimaryTechniqueChange?.(null);
      onSaved(saved, true);
      return;
    }

    if (dirty || flow.completedStep < 4) {
      const saved = await run(validateWeights(flow.groups, numeric), () =>
        saveCalculation(flow.id, versionRef.current, 'PARETO', flow.alpha, numeric),
      );
      if (!saved) return;
      versionRef.current = saved.version;
      savePrimaryTechnique(saved.id, activePrimary);
      onPrimaryTechniqueChange?.(activePrimary);
      onSaved(saved, true);
      return;
    }
    savePrimaryTechnique(flow.id, activePrimary);
    onPrimaryTechniqueChange?.(activePrimary);
    onNext();
  };

  return (
    <section className="flow-step" aria-labelledby="step4-h" data-testid="step4">
      <div className="section-head">
        <div>
          <h2 id="step4-h">ขั้นตอนที่ 1.3 : คำนวณและวิเคราะห์ (Calculate and Analyze Problems)</h2>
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

      {/* Shared CAR Information (collapsible, calculation variant) */}
      <CarInformationSection
        flowCode={formatCarCode(flow.code)}
        variant="calculation"
        state={carInfo}
        canEdit={flow.canEdit}
        onChange={updateCarInfo}
      />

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
                      step={0.001}
                      data-testid={`weight-${r.id}`}
                      aria-label={`น้ำหนักของหมวด ${r.name}`}
                      aria-invalid={errors[`weights.${r.id}`] ? true : undefined}
                      value={weights[r.id] ?? ''}
                      onChange={(e) => {
                        handleWeightChange(r.id, e.target.value);
                      }}
                    />
                    {errors[`weights.${r.id}`] && <small className="error-text">{errors[`weights.${r.id}`]}</small>}
                  </td>
                  <td className="num">
                    <input
                      className="cell-input num"
                      type="number"
                      step={0.001}
                      data-testid={`score-${r.id}`}
                      aria-label={`Score ของหมวด ${r.name}`}
                      value={scoreDrafts[r.id] ?? (Number.isFinite(r.score) ? String(Math.round(r.score * 1000) / 1000) : '')}
                      onChange={(e) => {
                        handleScoreChange(r.id, r.frequency, e.target.value);
                      }}
                      onBlur={() => {
                        clearScoreDraft(r.id);
                      }}
                    />
                  </td>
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
        {selectableTechniques.length === 0 ? (
          <span>
            FMEA ถูกเปิดใช้งานให้อัตโนมัติ (ไม่ได้เลือกเทคนิคเสริมอื่น) — กด <strong>ขั้นตอนต่อไป</strong> เพื่อไปยังขั้นตอนที่ 2 ทันที
          </span>
        ) : (
          <span>
            เลือกผลลัพธ์หลักจากเทคนิคเสริม (ไม่บังคับ — หากเลือกจะไปขั้นที่ 1.4, หากไม่เลือกจะข้ามไปขั้นที่ 2 ทันที):{' '}
            <strong>{activePrimary ? getTechniqueOption(activePrimary).label : 'ไม่ได้เลือก (ข้ามไปขั้นที่ 2)'}</strong>
          </span>
        )}
      </div>

      {fmeaError && (
        <p className="banner banner-danger" role="alert" data-testid="fmea-soe-error">
          {fmeaError}
        </p>
      )}

      <div className="stack technique-outputs" data-testid="technique-outputs">
        {selectedTechniques.map((techId) => {
          const OutputComponent = TECHNIQUE_OUTPUT_COMPONENTS[techId];
          const isMandatory = techId === MANDATORY_ANALYSIS_TECHNIQUE;
          const isSelected = !isMandatory && activePrimary === techId;
          const option = getTechniqueOption(techId);
          return (
            <div
              key={techId}
              className={`technique-selectable-wrap${isSelected ? ' technique-selectable-selected' : ''}`}
              data-testid={`technique-selectable-${techId}`}
              data-selected={isSelected ? 'true' : 'false'}
            >
              {isMandatory ? (
                <div className="technique-select-bar" data-testid="fmea-auto-bar">
                  <span>
                    <strong>{option.label}</strong> — ระบบเปิดใช้งานให้อัตโนมัติ
                  </span>
                  <span className="pill pill-system">อัตโนมัติ</span>
                </div>
              ) : (
                <label className="technique-select-bar">
                  <input
                    type="checkbox"
                    name="primary-technique-result"
                    data-testid={`choose-primary-${techId}`}
                    checked={isSelected}
                    disabled={!flow.canEdit}
                    onChange={() => {
                      choosePrimary(isSelected ? null : techId);
                    }}
                  />
                  <span>
                    ใช้ผลลัพธ์จากเทคนิค <strong>{option.label}</strong> เป็นหลักสำหรับขั้นที่ 1.4
                  </span>
                  {isSelected && <span className="pill pill-system">เลือกใช้งานแล้ว</span>}
                </label>
              )}
              <OutputComponent flow={flow} scores={rows} analysis={analysis} />
            </div>
          );
        })}
      </div>

      <StepNav
        step={4}
        busy={busy}
        canEdit={flow.canEdit}
        onBack={() => {
          void handleBack();
        }}
        primaryLabel="ขั้นตอนต่อไป"
        onPrimary={() => {
          void handleContinue();
        }}
      />
    </section>
  );
}
