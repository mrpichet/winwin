import { useState } from 'react';
import { generateRootCause, resetRootCause, saveRootCause } from '../../../api/flowApi';
import {
  FISHBONE_LABEL,
  METHOD_LABEL,
  SOURCE_LABEL,
  type FishboneCategory,
  type RootCauseAnalysis,
  type RootCauseItem,
  type RootCauseMethod,
} from '../../../api/flowTypes';
import { formatDateTime } from '../../../lib/date';
import { validateRootCause } from '../flowValidation';
import { nextId, StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

/**
 * รายการว่างของแต่ละวิธี.
 * @param method วิธี
 * @param id รหัส
 * @param level ลำดับ Why (5 Whys)
 * @returns รายการ
 */
export function blankItem(method: RootCauseMethod, id: string, level: number): RootCauseItem {
  // Step 1: ทุกช่องเป็น null ยกเว้นช่องของวิธีนั้น
  const base: RootCauseItem = {
    id,
    source: 'USER_ADDED',
    category: null,
    cause: null,
    level: null,
    question: null,
    answer: null,
    failureMode: null,
    effect: null,
    severity: null,
    occurrence: null,
    detection: null,
    rpn: null,
  };
  if (method === 'FISHBONE') return { ...base, category: 'METHOD', cause: '' };
  if (method === 'FIVE_WHYS') return { ...base, level, question: '', answer: '' };
  return { ...base, failureMode: '', effect: '', cause: '', severity: 5, occurrence: 5, detection: 5 };
}

/**
 * แก้ไขรายการ: รายการที่ระบบสร้างกลายเป็น USER_EDITED (backend กำหนดที่มาจริงอีกครั้งตอนบันทึก).
 * @param item รายการเดิม
 * @param patch ค่าที่เปลี่ยน
 * @returns รายการใหม่
 */
export function editItem(item: RootCauseItem, patch: Partial<RootCauseItem>): RootCauseItem {
  // Step 1: ปรับที่มาและคำนวณ RPN ใหม่
  const source = item.source === 'SYSTEM_RULE' || item.source === 'SYSTEM_LLM' ? 'USER_EDITED' : item.source;
  const next = { ...item, ...patch, source };
  const { severity: s, occurrence: o, detection: d } = next;
  return { ...next, rpn: s !== null && o !== null && d !== null ? s * o * d : null };
}

/**
 * ขั้นที่ 6: วิเคราะห์สาเหตุราก (Fishbone / 5 Whys / FMEA) — ระบบสร้างอัตโนมัติ แก้ไขได้ทุกช่อง และ Reset กลับค่าที่ระบบสร้าง.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step6RootCause({ flow, onSaved, onBack }: StepProps) {
  // Step 1: state
  const rc = flow.rootCause;
  const [method, setMethod] = useState<RootCauseMethod>(rc?.current?.method ?? 'FISHBONE');
  const [draft, setDraft] = useState<RootCauseAnalysis | null>(rc?.current ?? null);
  const [useLlm, setUseLlm] = useState(false);
  const [consent, setConsent] = useState(false);
  const { busy, errors, run } = useStepSave();
  const items = draft?.method === method ? draft.items : [];
  const setItems = (next: RootCauseItem[]) => {
    setDraft({ method, items: next });
  };
  const err = (i: number, k: string) => errors[`items[${String(i)}].${k}`];
  // Step 2: การกระทำกับ backend
  const generate = async () => {
    const saved = await run(useLlm && !consent ? { llmConsent: 'ต้องยืนยันความยินยอมก่อนส่งข้อมูลปัญหาให้ LLM' } : {}, () =>
      generateRootCause(flow.id, flow.version, method, useLlm, consent),
    );
    if (saved) {
      setDraft(saved.rootCause?.current ?? null);
      onSaved(saved, false);
    }
  };
  const reset = async () => {
    const saved = await run({}, () => resetRootCause(flow.id, flow.version));
    if (saved) {
      setDraft(saved.rootCause?.current ?? null);
      if (saved.rootCause?.current) setMethod(saved.rootCause.current.method);
      onSaved(saved, false);
    }
  };
  const submit = async () => {
    const body: RootCauseAnalysis = { method, items: items.map((it, i) => (method === 'FIVE_WHYS' ? { ...it, level: i + 1 } : it)) };
    const saved = await run(validateRootCause(body), () => saveRootCause(flow.id, flow.version, body));
    if (saved) onSaved(saved, true);
  };
  const add = () => {
    setItems([...items, blankItem(method, nextId('rc-u', items.map((i) => i.id)), items.length + 1)]);
  };
  const patch = (i: number, p: Partial<RootCauseItem>) => {
    setItems(items.map((it, j) => (j === i ? editItem(it, p) : it)));
  };
  const textField = (i: number, it: RootCauseItem, k: 'cause' | 'question' | 'answer' | 'failureMode' | 'effect', label: string) => (
    <label className={`field${err(i, k) ? ' field-error' : ''}`}>
      <span>{label}</span>
      <textarea
        data-testid={`rc-${k}-${String(i)}`}
        rows={4}
        value={it[k] ?? ''}
        maxLength={500}
        aria-invalid={err(i, k) ? true : undefined}
        onChange={(e) => {
          patch(i, { [k]: e.target.value });
        }}
      />
      {err(i, k) && <small className="error-text">{err(i, k)}</small>}
    </label>
  );
  const scoreField = (i: number, it: RootCauseItem, k: 'severity' | 'occurrence' | 'detection', label: string) => (
    <label className={`field${err(i, k) ? ' field-error' : ''}`}>
      <span>{label} (1–10)</span>
      <input
        type="number"
        min={1}
        max={10}
        step={1}
        className="cell-input num"
        data-testid={`rc-${k}-${String(i)}`}
        value={it[k] ?? ''}
        aria-invalid={err(i, k) ? true : undefined}
        onChange={(e) => {
          patch(i, { [k]: e.target.value === '' ? null : Number(e.target.value) });
        }}
      />
      {err(i, k) && <small className="error-text">{err(i, k)}</small>}
    </label>
  );
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step6-h" data-testid="step6">
      <h2 id="step6-h">ขั้นที่ 6: วิเคราะห์สาเหตุราก</h2>
      <StepErrors errors={errors} keys={['items', 'llmConsent', 'step', 'analysis']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        <div className="form-grid">
          <label className="field">
            <span>วิธีวิเคราะห์</span>
            <select
              data-testid="rc-method"
              value={method}
              onChange={(e) => {
                setMethod(e.target.value as RootCauseMethod);
              }}
            >
              {(Object.keys(METHOD_LABEL) as RootCauseMethod[]).map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {flow.llmAvailable && (
          <div className="subcard stack">
            <label className="check">
              <input
                type="checkbox"
                data-testid="rc-use-llm"
                checked={useLlm}
                onChange={(e) => {
                  setUseLlm(e.target.checked);
                }}
              />
              ใช้ LLM ช่วยสร้าง (ถ้าล้มเหลวระบบใช้กฎแทนอัตโนมัติ)
            </label>
            {useLlm && (
              <label className="check">
                <input
                  type="checkbox"
                  data-testid="rc-llm-consent"
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                  }}
                />
                ยินยอมส่งชื่อหมวดและสรุปปัญหาไปยังผู้ให้บริการ LLM ตามที่องค์กรตั้งค่าไว้
              </label>
            )}
          </div>
        )}
        <div className="button-row">
          <button type="button" className="btn" data-testid="rc-generate" disabled={busy} onClick={() => void generate()}>
            ให้ระบบสร้าง ({METHOD_LABEL[method]})
          </button>
          <button
            type="button"
            className="btn"
            data-testid="rc-reset"
            disabled={busy || !rc?.system}
            onClick={() => void reset()}
            title="กลับเป็นค่าที่ระบบสร้างครั้งล่าสุด"
          >
            Reset เป็นค่าที่ระบบสร้าง
          </button>
          <button type="button" className="btn" data-testid="rc-add" onClick={add}>
            + เพิ่มรายการ
          </button>
        </div>
        {rc?.note && (
          <p className="hint" data-testid="rc-note">
            {rc.note}
          </p>
        )}
        {rc?.generatedAt && (
          <p className="hint">
            สร้างโดย {rc.generator ? SOURCE_LABEL[rc.generator] : '-'} เมื่อ {formatDateTime(rc.generatedAt)}
            {rc.system && rc.system.method !== method ? ` (ค่าที่ระบบสร้างเป็นวิธี ${METHOD_LABEL[rc.system.method]})` : ''}
          </p>
        )}
        {items.length === 0 && <p className="muted">ยังไม่มีรายการ — กด “ให้ระบบสร้าง” หรือ “เพิ่มรายการ”</p>}
        <ol className="stack" data-testid="rc-items">
          {items.map((it, i) => (
            <li key={it.id} className={`rc-item rc-item-${method.toLowerCase()}`} data-testid={`rc-item-${String(i)}`}>
              <div className="rc-meta">
                <span>
                  {method === 'FIVE_WHYS' ? `Why ${String(i + 1)}` : `#${String(i + 1)}`}{' '}
                  <span className="pill" data-testid={`rc-source-${String(i)}`}>
                    {it.source ? SOURCE_LABEL[it.source] : '-'}
                  </span>
                  {method === 'FMEA' && <span className="pill"> RPN {it.rpn ?? '-'}</span>}
                </span>
                <button
                  type="button"
                  className="btn btn-link"
                  data-testid={`rc-delete-${String(i)}`}
                  aria-label={`ลบรายการที่ ${String(i + 1)}`}
                  onClick={() => {
                    setItems(items.filter((_, j) => j !== i));
                  }}
                >
                  ลบ
                </button>
              </div>
              {method === 'FISHBONE' && (
                <>
                  <label className={`field${err(i, 'category') ? ' field-error' : ''}`}>
                    <span>กิ่ง 6M</span>
                    <select
                      data-testid={`rc-category-${String(i)}`}
                      value={it.category ?? ''}
                      onChange={(e) => {
                        patch(i, { category: (e.target.value || null) as FishboneCategory | null });
                      }}
                    >
                      <option value="">—</option>
                      {(Object.keys(FISHBONE_LABEL) as FishboneCategory[]).map((c) => (
                        <option key={c} value={c}>
                          {FISHBONE_LABEL[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {textField(i, it, 'cause', 'สาเหตุ')}
                </>
              )}
              {method === 'FIVE_WHYS' && (
                <>
                  {textField(i, it, 'question', 'คำถาม (ทำไม?)')}
                  {textField(i, it, 'answer', 'คำตอบ')}
                </>
              )}
              {method === 'FMEA' && (
                <>
                  {textField(i, it, 'failureMode', 'รูปแบบความล้มเหลว')}
                  {textField(i, it, 'effect', 'ผลกระทบ')}
                  {textField(i, it, 'cause', 'สาเหตุ')}
                  {scoreField(i, it, 'severity', 'S')}
                  {scoreField(i, it, 'occurrence', 'O')}
                  {scoreField(i, it, 'detection', 'D')}
                </>
              )}
            </li>
          ))}
        </ol>
      </fieldset>
      <StepNav step={6} busy={busy} canEdit={flow.canEdit} onBack={onBack} onPrimary={() => void submit()} />
    </section>
  );
}
