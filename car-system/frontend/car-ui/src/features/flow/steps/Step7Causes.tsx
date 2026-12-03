import { useState } from 'react';
import { saveCauses } from '../../../api/flowApi';
import { KIND_LABEL, type CauseKind, type ConfirmedCause, type RootCauseItem } from '../../../api/flowTypes';
import { validateCauses } from '../flowValidation';
import { nextId, StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

/**
 * ข้อความสาเหตุของรายการวิเคราะห์ (Fishbone/FMEA = cause, 5 Whys = คำตอบ).
 * @param it รายการ
 * @returns ข้อความ
 */
export function itemText(it: RootCauseItem): string {
  // Step 1: เลือกช่องตามวิธี
  return (it.level !== null ? it.answer : it.cause)?.trim() ?? '';
}

/** แถวในฟอร์ม. */
interface Row extends ConfirmedCause {
  checked: boolean;
  manual: boolean;
}

/**
 * ขั้นที่ 7: ยืนยันสาเหตุจากผลวิเคราะห์ (หรือเพิ่มเอง) และแยกประเภท Occurrence / Escape(Detection).
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step7Causes({ flow, onSaved, onBack }: StepProps) {
  // Step 1: แถวจากผลวิเคราะห์ + สาเหตุที่บันทึกไว้
  const [rows, setRows] = useState<Row[]>(() => {
    const items = flow.rootCause?.current?.items ?? [];
    const fromItems: Row[] = items
      .filter((it) => itemText(it))
      .map((it) => {
        const saved = flow.causes.find((c) => c.rootCauseItemId === it.id);
        return { id: saved?.id ?? `cause-${it.id}`, text: saved?.text ?? itemText(it), kind: saved?.kind ?? null, rootCauseItemId: it.id, checked: !!saved, manual: false };
      });
    const manual: Row[] = flow.causes
      .filter((c) => !c.rootCauseItemId || !items.some((it) => it.id === c.rootCauseItemId))
      .map((c) => ({ ...c, checked: true, manual: true }));
    return [...fromItems, ...manual];
  });
  const { busy, errors, run } = useStepSave();
  const update = (i: number, p: Partial<Row>) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  };
  // Step 2: บันทึกเฉพาะที่ติ๊กยืนยัน
  const submit = async () => {
    const causes: ConfirmedCause[] = rows
      .filter((r) => r.checked)
      .map((r) => ({ id: r.id, text: r.text.trim(), kind: r.kind, rootCauseItemId: r.rootCauseItemId }));
    const saved = await run(validateCauses(causes), () => saveCauses(flow.id, flow.version, causes));
    if (saved) onSaved(saved, true);
  };
  const count = (k: CauseKind) => rows.filter((r) => r.checked && r.kind === k).length;
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step7-h" data-testid="step7">
      <h2 id="step7-h">ขั้นที่ 7: ยืนยันสาเหตุ</h2>
      <p className="hint">
        ติ๊กสาเหตุที่ยืนยันแล้ว และระบุประเภท: ต้องมีทั้งสาเหตุที่ทำให้เกิด (Occurrence) และสาเหตุที่หลุดรอด/ตรวจไม่พบ (Escape/Detection)
      </p>
      <p>
        Occurrence: <strong data-testid="count-occurrence">{count('OCCURRENCE')}</strong> · Escape/Detection:{' '}
        <strong data-testid="count-escape">{count('ESCAPE')}</strong>
      </p>
      <StepErrors errors={errors} keys={['occurrence', 'escape', 'causes', 'step']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        <ul className="stack">
          {rows.map((r, i) => (
            <li key={r.id} className="rc-item" data-testid={`cause-${String(i)}`}>
              <label className="check">
                <input
                  type="checkbox"
                  data-testid={`cause-check-${String(i)}`}
                  checked={r.checked}
                  onChange={(e) => {
                    update(i, { checked: e.target.checked });
                  }}
                />
                ยืนยัน {r.manual && <span className="pill">เพิ่มเอง</span>}
              </label>
              <label className="field">
                <span>สาเหตุ</span>
                <input
                  data-testid={`cause-text-${String(i)}`}
                  value={r.text}
                  maxLength={500}
                  aria-invalid={errors[`causes[${String(i)}].text`] ? true : undefined}
                  onChange={(e) => {
                    update(i, { text: e.target.value });
                  }}
                />
              </label>
              <fieldset className="choice-row">
                <legend className="visually-hidden">ประเภทของสาเหตุที่ {i + 1}</legend>
                {(['OCCURRENCE', 'ESCAPE'] as CauseKind[]).map((k) => (
                  <label key={k}>
                    <input
                      type="radio"
                      name={`kind-${r.id}`}
                      data-testid={`cause-kind-${k}-${String(i)}`}
                      checked={r.kind === k}
                      onChange={() => {
                        update(i, { kind: k, checked: true });
                      }}
                    />
                    {KIND_LABEL[k]}
                  </label>
                ))}
              </fieldset>
            </li>
          ))}
        </ul>
        <div className="button-row">
          <button
            type="button"
            className="btn"
            data-testid="add-cause"
            onClick={() => {
              setRows((rs) => [...rs, { id: nextId('cause-m', rs.map((r) => r.id)), text: '', kind: null, rootCauseItemId: null, checked: true, manual: true }]);
            }}
          >
            + เพิ่มสาเหตุเอง
          </button>
        </div>
      </fieldset>
      <StepNav step={7} busy={busy} canEdit={flow.canEdit} onBack={onBack} onPrimary={() => void submit()} />
    </section>
  );
}
