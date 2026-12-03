import { useState } from 'react';
import { saveSelection } from '../../../api/flowApi';
import { formatNumber } from '../../../lib/format';
import { validateSelection } from '../flowValidation';
import { StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

/**
 * ขั้นที่ 5: เลือกปัญหาที่จะแก้ — ตามผลวิเคราะห์ หรือเลือกหมวดอื่นพร้อมเหตุผล (บังคับ).
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step5Selection({ flow, onSaved, onBack }: StepProps) {
  // Step 1: state (เริ่มจากที่เลือกไว้ หรือหมวดที่ระบบแนะนำ)
  const recommended = flow.analysis?.recommendedGroupId ?? null;
  const [groupId, setGroupId] = useState<string>(flow.selection?.groupId ?? recommended ?? '');
  const [reason, setReason] = useState<string>(flow.selection?.reason ?? '');
  const { busy, errors, run } = useStepSave();
  const scores = flow.analysis?.scores ?? [];
  const differs = groupId !== '' && groupId !== recommended;
  // Step 2: บันทึก
  const submit = async () => {
    const r = differs ? reason.trim() : '';
    const saved = await run(validateSelection(groupId, r, recommended), () => saveSelection(flow.id, flow.version, groupId, r || null));
    if (saved) onSaved(saved, true);
  };
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step5-h" data-testid="step5">
      <h2 id="step5-h">ขั้นที่ 5: เลือกปัญหาที่จะแก้</h2>
      {flow.analysis?.recommendationReason && (
        <p className="banner">
          <strong>ผลวิเคราะห์แนะนำ: </strong>
          {flow.analysis.recommendationReason}
        </p>
      )}
      <StepErrors errors={errors} keys={['step']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        <fieldset className="stack" aria-describedby={errors.groupId ? 'sel-err' : undefined}>
          <legend>หมวดปัญหา (เรียงตาม Score)</legend>
          {scores.map((s) => (
            <label key={s.groupId} className="selection-option check">
              <input
                type="radio"
                name="selection"
                data-testid={`select-${s.groupId}`}
                checked={groupId === s.groupId}
                onChange={() => {
                  setGroupId(s.groupId);
                }}
              />
              <span>
                <strong>{s.name}</strong> · ความถี่ {s.frequency} × น้ำหนัก {formatNumber(s.weight)} = Score {formatNumber(s.score)}
                {s.groupId === recommended && <span className="badge badge-success"> ตามผลวิเคราะห์</span>}
              </span>
            </label>
          ))}
          {errors.groupId && (
            <small id="sel-err" className="error-text">
              {errors.groupId}
            </small>
          )}
        </fieldset>
        {differs && (
          <label className={`field${errors.reason ? ' field-error' : ''}`}>
            <span>
              เหตุผลที่เลือกต่างจากผลวิเคราะห์<span aria-hidden="true" className="required"> *</span>
            </span>
            <textarea
              data-testid="selection-reason"
              rows={3}
              maxLength={2000}
              aria-required="true"
              aria-invalid={errors.reason ? true : undefined}
              aria-describedby={errors.reason ? 'reason-err' : undefined}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
            {errors.reason && (
              <small id="reason-err" className="error-text">
                {errors.reason}
              </small>
            )}
          </label>
        )}
      </fieldset>
      <StepNav step={5} busy={busy} canEdit={flow.canEdit} onBack={onBack} onPrimary={() => void submit()} />
    </section>
  );
}
