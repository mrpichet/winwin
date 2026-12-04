import { useState } from 'react';
import { Link } from 'react-router';
import { saveEffectiveness } from '../../../api/flowApi';
import type { MeasureInput } from '../../../api/flowTypes';
import { EffectivenessChart } from '../../../components/charts/EffectivenessChart';
import { todayIso } from '../../../lib/date';
import { validateEffectiveness } from '../flowValidation';
import { nextId, StepErrors, StepNav, toNumber, useStepSave, type StepProps } from '../stepKit';

/** แถวในฟอร์ม (ตัวเลขเป็นข้อความ). */
interface Row {
  id: string;
  metric: string;
  before: string;
  after: string;
  lowerIsBetter: boolean;
}

/**
 * ขั้นที่ 9: บันทึกผลประสิทธิผล (ก่อน/หลัง) พร้อมกราฟและข้อสรุป.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step9Effectiveness({ flow, onSaved, onBack }: StepProps) {
  // Step 1: state
  const eff = flow.effectiveness;
  const [rows, setRows] = useState<Row[]>(() => {
    if (eff?.measures.length) {
      return eff.measures.map((m) => ({ id: m.id, metric: m.metric, before: String(m.before), after: String(m.after), lowerIsBetter: m.lowerIsBetter }));
    }
    const selectedIds = flow.selection?.groupIds ?? (flow.selection?.groupId ? [flow.selection.groupId] : []);
    const baselines = selectedIds.flatMap((groupId) => {
      const score = flow.analysis?.scores.find((item) => item.groupId === groupId);
      return score ? [{
        id: `m-${groupId}`,
        metric: `ความถี่ปัญหา: ${score.name}`,
        before: String(score.frequency),
        after: '',
        lowerIsBetter: true,
      }] : [];
    });
    return baselines.length ? baselines : [{ id: 'm-1', metric: '', before: '', after: '', lowerIsBetter: true }];
  });
  const [checkedOn, setCheckedOn] = useState(eff?.checkedOn ?? todayIso());
  const [conclusion, setConclusion] = useState(eff?.conclusion ?? '');
  const { busy, errors, run } = useStepSave();
  const update = (i: number, p: Partial<Row>) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  };
  const err = (i: number, k: string) => errors[`measures[${String(i)}].${k}`];
  // Step 2: บันทึก
  const submit = async () => {
    const measures: MeasureInput[] = rows.map((r) => ({ id: r.id, metric: r.metric.trim(), before: toNumber(r.before), after: toNumber(r.after), lowerIsBetter: r.lowerIsBetter }));
    const saved = await run(validateEffectiveness(measures, checkedOn, todayIso()), () =>
      saveEffectiveness(flow.id, flow.version, measures, checkedOn || null, conclusion.trim() || null),
    );
    if (saved) onSaved(saved, false);
  };
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step9-h" data-testid="step9">
      <h2 id="step9-h">ขั้นที่ 9: ตรวจประสิทธิผล</h2>
      <StepErrors errors={errors} keys={['measures', 'checkedOn', 'step']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        {!eff?.measures.length && rows.some((row) => row.before !== '') && (
          <p className="hint">ระบบเติมค่าก่อนจากความถี่ของหมวดที่เลือกในขั้นที่ 5 สามารถแก้ไขค่าได้ ส่วนค่าหลังให้กรอกผลหลังดำเนินมาตรการ</p>
        )}
        <ol className="stack">
          {rows.map((r, i) => (
            <li key={r.id} className="rc-item measure-row" data-testid={`measure-${String(i)}`}>
              <label className={`field${err(i, 'metric') ? ' field-error' : ''}`}>
                <span>ตัวชี้วัด *</span>
                <input
                  data-testid={`measure-metric-${String(i)}`}
                  value={r.metric}
                  maxLength={200}
                  aria-invalid={err(i, 'metric') ? true : undefined}
                  onChange={(e) => {
                    update(i, { metric: e.target.value });
                  }}
                />
                <small className="error-text" aria-live="polite">{err(i, 'metric') || '\u00a0'}</small>
              </label>
              {(['before', 'after'] as const).map((k) => (
                <label key={k} className={`field${err(i, k) ? ' field-error' : ''}`}>
                  <span>{k === 'before' ? 'ค่าก่อน *' : 'ค่าหลัง *'}</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className="cell-input num"
                    data-testid={`measure-${k}-${String(i)}`}
                    value={r[k]}
                    aria-invalid={err(i, k) ? true : undefined}
                    onChange={(e) => {
                      update(i, { [k]: e.target.value });
                    }}
                  />
                  <small className="error-text" aria-live="polite">{err(i, k) || '\u00a0'}</small>
                </label>
              ))}
              <label className="field">
                <span>ทิศทางที่ดี</span>
                <select
                  value={r.lowerIsBetter ? 'lower' : 'higher'}
                  onChange={(e) => {
                    update(i, { lowerIsBetter: e.target.value === 'lower' });
                  }}
                >
                  <option value="lower">ค่าน้อยดีกว่า</option>
                  <option value="higher">ค่ามากดีกว่า</option>
                </select>
              </label>
              {rows.length > 1 && (
                <button
                  type="button"
                  className="btn btn-link"
                  aria-label={`ลบตัวชี้วัดที่ ${String(i + 1)}`}
                  onClick={() => {
                    setRows((rs) => rs.filter((_, j) => j !== i));
                  }}
                >
                  ลบ
                </button>
              )}
            </li>
          ))}
        </ol>
        <div className="button-row">
          <button
            type="button"
            className="btn"
            data-testid="add-measure"
            onClick={() => {
              setRows((rs) => [...rs, { id: nextId('m-', rs.map((r) => r.id)), metric: '', before: '', after: '', lowerIsBetter: true }]);
            }}
          >
            + เพิ่มตัวชี้วัด
          </button>
        </div>
        <div className="form-grid">
          <label className={`field${errors.checkedOn ? ' field-error' : ''}`}>
            <span>วันที่ตรวจ *</span>
            <input
              type="date"
              max={todayIso()}
              data-testid="checked-on"
              value={checkedOn}
              onChange={(e) => {
                setCheckedOn(e.target.value);
              }}
            />
            {errors.checkedOn && <small className="error-text">{errors.checkedOn}</small>}
          </label>
          <label className="field">
            <span>สรุปผล</span>
            <textarea
              rows={2}
              maxLength={2000}
              data-testid="conclusion"
              value={conclusion}
              onChange={(e) => {
                setConclusion(e.target.value);
              }}
            />
          </label>
        </div>
      </fieldset>
      {eff && (
        <div className="stack" data-testid="effectiveness-result">
          <p className={`banner ${eff.effective ? '' : 'banner-warning'}`} data-testid="effective-verdict">
            <strong>{eff.effective ? '✓ มาตรการได้ผล' : '✗ ยังไม่ได้ผลครบทุกตัวชี้วัด'}</strong>
            {eff.conclusion ? ` — ${eff.conclusion}` : ''}
          </p>
          <EffectivenessChart measures={eff.measures} />
          <div className="button-row no-print">
            <Link className="btn btn-primary" to={`/flows/${encodeURIComponent(flow.id)}/effectiveness/print`} target="_blank" rel="noopener noreferrer">
              พิมพ์ / บันทึกผลเป็น PDF
            </Link>
          </div>
        </div>
      )}
      <StepNav step={9} busy={busy} canEdit={flow.canEdit} onBack={onBack} primaryLabel="บันทึกผลประสิทธิผล" onPrimary={() => void submit()} />
    </section>
  );
}
