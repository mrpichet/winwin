import { useState } from 'react';
import { saveCalculation } from '../../../api/flowApi';
import { ALPHAS, TECHNIQUE_LABEL, type ChiSquareResult, type FlowDetail, type Technique } from '../../../api/flowTypes';
import { ChiSquareChart } from '../../../components/charts/ChiSquareChart';
import { ScoreParetoChart } from '../../../components/charts/ScoreParetoChart';
import { formatNumber } from '../../../lib/format';
import { validateWeights } from '../flowValidation';
import { StepErrors, StepNav, toNumber, useStepSave, type StepProps } from '../stepKit';
import { groupFrequency } from './Step3Grouping';

/**
 * คะแนนของหมวดในฟอร์ม (ความถี่ × น้ำหนัก) เรียงจากมากไปน้อย — ใช้แสดงตัวอย่างก่อนกดคำนวณ.
 * @param flow flow
 * @param weights น้ำหนักในฟอร์ม
 * @returns แถวคะแนน
 */
export function previewScores(flow: FlowDetail, weights: Record<string, string>) {
  // Step 1: คำนวณ Score ต่อหมวด
  return flow.groups
    .map((g) => {
      const frequency = groupFrequency(g, flow.problems);
      const weight = toNumber(weights[g.id] ?? '');
      return { id: g.id, name: g.name, frequency, weight, score: Number.isFinite(weight) ? frequency * weight : Number.NaN };
    })
    .sort((a, b) => (Number.isNaN(b.score) ? -1 : b.score) - (Number.isNaN(a.score) ? -1 : a.score));
}

/**
 * ผล chi-square: ตาราง observed/expected/residual, χ², df, p, ข้อสรุป และคำเตือน.
 * @param props ผลการทดสอบ
 * @returns JSX
 */
function ChiSquarePanel({ result }: { result: ChiSquareResult }) {
  // Step 1: render
  return (
    <div className="stack" data-testid="chi-result">
      {result.warnings.length > 0 && (
        <div className="banner banner-warning" role="alert" data-testid="chi-warnings">
          <strong>คำเตือน: </strong>
          <ul className="inline-list">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <dl className="stat-inline">
        <div>
          <dt>χ²</dt>
          <dd data-testid="chi-stat">{formatNumber(result.chiSquare, 4)}</dd>
        </div>
        <div>
          <dt>df</dt>
          <dd data-testid="chi-df">{result.degreesOfFreedom}</dd>
        </div>
        <div>
          <dt>p-value</dt>
          <dd data-testid="chi-p">{formatNumber(result.pValue, 4)}</dd>
        </div>
        <div>
          <dt>alpha</dt>
          <dd>{result.alpha}</dd>
        </div>
        <div>
          <dt>ค่าวิกฤตของ |residual|</dt>
          <dd>{formatNumber(result.criticalResidual, 3)}</dd>
        </div>
      </dl>
      <p className={result.rejectH0 ? 'warning-text' : ''} data-testid="chi-conclusion">
        <strong>ข้อสรุป: </strong>
        {result.conclusion}
      </p>
      <div className="table-wrap">
        <table className="table table-compact" data-testid="chi-table">
          <caption className="visually-hidden">ตาราง Chi-square goodness-of-fit</caption>
          <thead>
            <tr>
              <th scope="col">หมวด</th>
              <th scope="col" className="num">Observed</th>
              <th scope="col" className="num">Expected</th>
              <th scope="col" className="num">Std. residual</th>
              <th scope="col">มีนัยสำคัญ</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((r) => (
              <tr key={r.groupId} className={r.significant ? 'row-warning' : undefined}>
                <td>{r.name}</td>
                <td className="num">{r.observed}</td>
                <td className="num">{formatNumber(r.expected)}</td>
                <td className="num">{formatNumber(r.residual, 3)}</td>
                <td>{r.significant ? `ใช่ (|r| > ${formatNumber(result.criticalResidual, 3)})` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ChiSquareChart result={result} />
      <p className="hint">Hypothesis ใช้ความถี่เท่านั้น; น้ำหนักใช้จัดอันดับ Score สำหรับการเลือกในขั้นที่ 5</p>
    </div>
  );
}

/**
 * ขั้นที่ 4: น้ำหนัก → Score = ความถี่ × น้ำหนัก (เรียงมากไปน้อย) แล้ววิเคราะห์ด้วย Pareto หรือ Chi-square ตามเทคนิค.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step4Calculation({ flow, onSaved, onNext, onBack }: StepProps) {
  // Step 1: state (น้ำหนักเริ่มจากค่าที่บันทึก หรือค่าเริ่มต้นที่ระบบให้)
  const [technique, setTechnique] = useState<Technique>(flow.technique);
  const [alpha, setAlpha] = useState<number>(flow.alpha);
  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(flow.groups.map((g) => [g.id, flow.weights[g.id] === undefined ? '' : String(flow.weights[g.id])])),
  );
  const { busy, errors, run } = useStepSave();
  const rows = previewScores(flow, weights);
  const numeric = Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, toNumber(v)]));
  const dirty =
    technique !== flow.technique || alpha !== flow.alpha || flow.groups.some((g) => numeric[g.id] !== flow.weights[g.id]);
  const analysis = flow.completedStep >= 4 && !dirty ? flow.analysis : null;
  // Step 2: คำนวณ (บันทึกแล้วแสดงผลในขั้นเดิม)
  const calculate = async () => {
    const saved = await run(validateWeights(flow.groups, numeric), () => saveCalculation(flow.id, flow.version, technique, alpha, numeric));
    if (saved) onSaved(saved, false);
  };
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step4-h" data-testid="step4">
      <h2 id="step4-h">ขั้นที่ 4: คำนวณและวิเคราะห์</h2>
      <StepErrors errors={errors} keys={['technique', 'alpha', 'step']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        <fieldset className="choice-row">
          <legend>เทคนิค</legend>
          {(['PARETO', 'HYPOTHESIS'] as Technique[]).map((t) => (
            <label key={t}>
              <input
                type="radio"
                name="calc-technique"
                data-testid={`calc-technique-${t}`}
                checked={technique === t}
                onChange={() => {
                  setTechnique(t);
                }}
              />
              {TECHNIQUE_LABEL[t]}
            </label>
          ))}
        </fieldset>
        {technique === 'HYPOTHESIS' && (
          <label className="field">
            <span>ระดับนัยสำคัญ (alpha)</span>
            <select
              data-testid="alpha"
              value={String(alpha)}
              onChange={(e) => {
                setAlpha(Number(e.target.value));
              }}
            >
              {ALPHAS.map((a) => (
                <option key={a} value={String(a)}>
                  {a}
                  {a === 0.05 ? ' (ค่าเริ่มต้น)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="table-wrap">
          <table className="table table-compact" data-testid="score-table">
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

      {dirty && flow.completedStep >= 4 && <p className="banner banner-warning">มีการเปลี่ยนแปลง — กด “คำนวณ” เพื่อดูผลล่าสุด</p>}
      {analysis?.technique === 'PARETO' && analysis.pareto && (
        <div className="stack" data-testid="pareto-result">
          <ScoreParetoChart pareto={analysis.pareto} />
        </div>
      )}
      {analysis?.technique === 'HYPOTHESIS' && analysis.chiSquare && <ChiSquarePanel result={analysis.chiSquare} />}
      {analysis?.recommendationReason && (
        <p className="banner" data-testid="recommendation">
          <strong>ผลแนะนำ: </strong>
          {analysis.recommendationReason}
        </p>
      )}

      <StepNav
        step={4}
        busy={busy}
        canEdit={flow.canEdit}
        onBack={onBack}
        primaryLabel={analysis ? 'คำนวณใหม่' : 'คำนวณ'}
        onPrimary={() => void calculate()}
        extra={
          analysis ? (
            <button type="button" className="btn btn-secondary" data-testid="step-continue" onClick={onNext}>
              ไปขั้นถัดไป
            </button>
          ) : undefined
        }
      />
    </section>
  );
}
