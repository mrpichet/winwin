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
  const savedGroupIds = flow.selection?.groupIds ?? [];
  const initialGroupIds = savedGroupIds.length > 0
    ? savedGroupIds
    : flow.selection?.groupId
      ? [flow.selection.groupId]
      : recommended
        ? [recommended]
        : [];
  const [groupIds, setGroupIds] = useState<string[]>(initialGroupIds);
  const [reason, setReason] = useState<string>(flow.selection?.reason ?? '');
  const { busy, errors, run } = useStepSave();
  const scores = flow.analysis?.scores ?? [];
  const differs = !(groupIds.length === 1 && groupIds[0] === recommended);
  const toggle = (id: string, checked: boolean) => {
    setGroupIds((current) => checked ? [...current, id] : current.filter((value) => value !== id));
  };
  const move = (index: number, delta: number) => {
    setGroupIds((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      if (item !== undefined) next.splice(target, 0, item);
      return next;
    });
  };
  // Step 2: บันทึก
  const submit = async () => {
    const r = differs ? reason.trim() : '';
    const saved = await run(validateSelection(groupIds, r, recommended), () => saveSelection(flow.id, flow.version, groupIds, r || null));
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
        <fieldset className="stack" aria-describedby={errors.groupIds || errors.groupId ? 'sel-err' : undefined}>
          <legend>เลือกหมวดปัญหาที่จะแก้ (เรียงตาม Score, เลือกได้หลายหมวด)</legend>
          <div className="table-wrap">
            <table className="table table-compact selection-table" data-testid="selection-table">
              <caption className="visually-hidden">เลือกหมวดปัญหาที่จะแก้</caption>
              <thead>
                <tr>
                  <th scope="col">เลือก</th>
                  <th scope="col">หมวดปัญหา</th>
                  <th scope="col">ความถี่</th>
                  <th scope="col">น้ำหนัก</th>
                  <th scope="col">Score</th>
                  <th scope="col">ผลวิเคราะห์</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((s) => (
                  <tr key={s.groupId}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`เลือก ${s.name}`}
                        data-testid={`select-${s.groupId}`}
                        checked={groupIds.includes(s.groupId)}
                        onChange={(e) => {
                          toggle(s.groupId, e.target.checked);
                        }}
                      />
                    </td>
                    <td><strong>{s.name}</strong></td>
                    <td className="num">{s.frequency}</td>
                    <td className="num">{formatNumber(s.weight)}</td>
                    <td className="num">{formatNumber(s.score)}</td>
                    <td>{s.groupId === recommended ? <span className="badge badge-success">แนะนำ</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {groupIds.length > 0 && (
            <div className="selection-order" aria-label="ลำดับการแก้ไข">
              <strong>ลำดับการแก้ไข</strong>
              <div className="table-wrap">
                <table className="table table-compact selection-order-table" data-testid="selection-order-table">
                  <caption className="visually-hidden">ลำดับการแก้ไขหมวดปัญหา</caption>
                  <thead>
                    <tr>
                      <th scope="col">ลำดับ</th>
                      <th scope="col">หมวดปัญหา</th>
                      <th scope="col">ปรับลำดับ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupIds.map((id, index) => {
                      const selected = scores.find((score) => score.groupId === id);
                      return (
                        <tr key={id}>
                          <td className="num"><strong>{index + 1}</strong></td>
                          <td>{selected?.name ?? id}</td>
                          <td>
                            <button type="button" className="btn btn-link" aria-label={`เลื่อน ${selected?.name ?? id} ขึ้น`} disabled={index === 0} onClick={() => { move(index, -1); }}>ขึ้น</button>
                            <button type="button" className="btn btn-link" aria-label={`เลื่อน ${selected?.name ?? id} ลง`} disabled={index === groupIds.length - 1} onClick={() => { move(index, 1); }}>ลง</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {(errors.groupIds || errors.groupId) && (
            <small id="sel-err" className="error-text">
              {errors.groupIds || errors.groupId}
            </small>
          )}
        </fieldset>
        {differs && (
          <label className={`field${errors.reason ? ' field-error' : ''}`}>
            <span>
              เหตุผลที่เลือกหลายหมวดหรือเลือกต่างจากผลวิเคราะห์<span aria-hidden="true" className="required"> *</span>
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
