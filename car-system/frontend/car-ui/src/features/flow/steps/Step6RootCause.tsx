import { useState } from 'react';
import { generateRootCause, resetRootCause, saveCauses, saveRootCause } from '../../../api/flowApi';
import {
  FISHBONE_LABEL,
  METHOD_LABEL,
  SOURCE_LABEL,
  type ConfirmedCause,
  type FishboneCategory,
  type FlowDetail,
  type ItemSource,
  type RootCauseAnalysis,
  type RootCauseItem,
  type RootCauseMethod,
} from '../../../api/flowTypes';
import { formatDateTime } from '../../../lib/date';
import { validateRootCause, type FieldErrors } from '../flowValidation';
import { nextId, StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

interface RootCauseMethodOption {
  id: RootCauseMethod;
  label: string;
  description: string;
}

interface MethodResultState {
  system: RootCauseItem[] | null;
  current: RootCauseItem[];
  generator: ItemSource | null;
  note: string | null;
  generatedAt: string | null;
}

type ResultsByMethod = Partial<Record<RootCauseMethod, MethodResultState>>;

const ROOT_CAUSE_METHODS: readonly RootCauseMethodOption[] = [
  {
    id: 'FISHBONE',
    label: 'Fishbone (6M)',
    description: 'แผนผังก้างปลาแยกสาเหตุตาม 6M (Man, Machine, Method, Material, Measurement, Environment)',
  },
  {
    id: 'FIVE_WHYS',
    label: '5 Whys',
    description: 'ตั้งคำถาม “ทำไม” ต่อเนื่องเพื่อสืบค้นถึงสาเหตุรากแท้จริง',
  },
  {
    id: 'FMEA',
    label: 'FMEA',
    description: 'Failure Mode and Effects Analysis พร้อมประเมินคะแนนความเสี่ยง (RPN)',
  },
] as const;

const VALID_METHODS = new Set<string>(ROOT_CAUSE_METHODS.map((m) => m.id));
const METHODS_STORAGE_PREFIX = 'car-flow:step6:methods:';
const RESULTS_STORAGE_PREFIX = 'car-flow:step6:results:';

function loadSelectedMethods(flowId: string, fallback: RootCauseMethod): RootCauseMethod[] {
  try {
    const raw = window.localStorage.getItem(`${METHODS_STORAGE_PREFIX}${flowId}`);
    if (!raw) return [fallback];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [fallback];
    const valid = parsed.filter((item): item is RootCauseMethod => typeof item === 'string' && VALID_METHODS.has(item));
    return valid.length > 0 ? valid : [fallback];
  } catch {
    return [fallback];
  }
}

function saveSelectedMethods(flowId: string, methods: readonly RootCauseMethod[]): void {
  try {
    window.localStorage.setItem(`${METHODS_STORAGE_PREFIX}${flowId}`, JSON.stringify(methods));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function loadResultsByMethod(flow: FlowDetail): ResultsByMethod {
  let stored: ResultsByMethod = {};
  try {
    const raw = window.localStorage.getItem(`${RESULTS_STORAGE_PREFIX}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        stored = parsed;
      }
    }
  } catch {
    stored = {};
  }

  // Hydrate backend's current rootCause if that method isn't already in local state
  const rc = flow.rootCause;
  if (rc?.current && !stored[rc.current.method]) {
    stored = {
      ...stored,
      [rc.current.method]: {
        system: rc.system?.method === rc.current.method ? rc.system.items : null,
        current: rc.current.items,
        generator: rc.generator,
        note: rc.note,
        generatedAt: rc.generatedAt,
      },
    };
  }
  return stored;
}

function saveResultsByMethod(flowId: string, results: ResultsByMethod): void {
  try {
    window.localStorage.setItem(`${RESULTS_STORAGE_PREFIX}${flowId}`, JSON.stringify(results));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * รายการว่างของแต่ละวิธี.
 * @param method วิธี
 * @param id รหัส
 * @param level ลำดับ Why (5 Whys)
 * @returns รายการ
 */
export function blankItem(method: RootCauseMethod, id: string, level: number): RootCauseItem {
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
  const source = item.source === 'SYSTEM_RULE' || item.source === 'SYSTEM_LLM' ? 'USER_EDITED' : item.source;
  const next = { ...item, ...patch, source };
  const { severity: s, occurrence: o, detection: d } = next;
  return { ...next, rpn: s !== null && o !== null && d !== null ? s * o * d : null };
}

function extractCauseText(method: RootCauseMethod, item: RootCauseItem): string {
  if (method === 'FIVE_WHYS') return (item.answer || item.question || '').trim();
  return (item.cause || item.failureMode || '').trim();
}

/**
 * รวบรวม ConfirmedCause จากทุกวิธีที่เลือกในขั้นที่ 6 เพื่อให้ backend ผ่านกติกาสำหรับขั้นมาตรการแก้ไขได้ทันที.
 */
function buildAutoConfirmedCauses(
  savedFlow: FlowDetail,
  analyses: readonly RootCauseAnalysis[],
): ConfirmedCause[] {
  const extracted: { id: string; text: string; rootCauseItemId: string | null }[] = [];
  const seen = new Set<string>();

  for (const analysis of analyses) {
    for (const item of analysis.items) {
      const text = extractCauseText(analysis.method, item);
      const key = text.toLowerCase();
      if (text.length > 0 && !seen.has(key)) {
        seen.add(key);
        extracted.push({
          id: `c-${String(extracted.length + 1)}`,
          text,
          rootCauseItemId: analysis.method === savedFlow.rootCause?.current?.method ? item.id : null,
        });
      }
    }
  }

  if (extracted.length === 0) {
    return savedFlow.causes.length >= 2
      ? savedFlow.causes
      : [
          { id: 'c-1', text: 'สาเหตุหลักที่ทำให้เกิดปัญหา', kind: 'OCCURRENCE', rootCauseItemId: null },
          { id: 'c-2', text: 'จุดหลุดรอดในกระบวนการตรวจสอบ', kind: 'ESCAPE', rootCauseItemId: null },
        ];
  }

  const confirmed: ConfirmedCause[] = extracted.map((entry, idx) => ({
    id: entry.id,
    text: entry.text,
    kind: idx === extracted.length - 1 && extracted.length > 1 ? 'ESCAPE' : 'OCCURRENCE',
    rootCauseItemId: entry.rootCauseItemId,
  }));

  const firstConfirmed = confirmed[0];
  if (firstConfirmed && !confirmed.some((c) => c.kind === 'ESCAPE')) {
    confirmed.push({
      id: `c-${String(confirmed.length + 1)}`,
      text: `จุดตรวจจับหลุดรอด: ${firstConfirmed.text}`,
      kind: 'ESCAPE',
      rootCauseItemId: firstConfirmed.rootCauseItemId,
    });
  }
  return confirmed;
}

/**
 * ขั้นที่ 6: วิเคราะห์สาเหตุราก — เลือกได้หลายวิธีแบบ Checkbox Cards, กดสร้างทั้งหมดในคลิกเดียว และแสดงผลทุกวิธีพร้อมกันแบบ Stacked Cards.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step6RootCause({ flow, onSaved, onBack }: StepProps) {
  const fallbackMethod: RootCauseMethod = flow.rootCause?.current?.method ?? 'FISHBONE';

  const [selectedMethods, setSelectedMethods] = useState<RootCauseMethod[]>(() =>
    loadSelectedMethods(flow.id, fallbackMethod),
  );
  const [resultsByMethod, setResultsByMethod] = useState<ResultsByMethod>(() => loadResultsByMethod(flow));
  const [useLlm, setUseLlm] = useState(false);
  const [consent, setConsent] = useState(false);
  const { busy, errors, run } = useStepSave();

  const toggleMethod = (id: RootCauseMethod) => {
    setSelectedMethods((prev) => {
      const next = prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id];
      saveSelectedMethods(flow.id, next);
      return next;
    });
  };

  const setMethodItems = (method: RootCauseMethod, items: RootCauseItem[]) => {
    setResultsByMethod((prev) => {
      const existing = prev[method];
      const next: ResultsByMethod = {
        ...prev,
        [method]: {
          system: existing?.system ?? null,
          current: items,
          generator: existing?.generator ?? null,
          note: existing?.note ?? null,
          generatedAt: existing?.generatedAt ?? null,
        },
      };
      saveResultsByMethod(flow.id, next);
      return next;
    });
  };

  const generateAll = async () => {
    const check: FieldErrors = {};
    if (selectedMethods.length === 0) {
      check.methods = 'กรุณาเลือกวิธีวิเคราะห์สาเหตุอย่างน้อย 1 วิธี';
    }
    if (useLlm && !consent) {
      check.llmConsent = 'ต้องยืนยันความยินยอมก่อนส่งข้อมูลปัญหาให้ LLM';
    }

    const outcome = await run(check, async () => {
      let latestFlow = flow;
      const updatedMap: ResultsByMethod = { ...resultsByMethod };

      for (const method of selectedMethods) {
        latestFlow = await generateRootCause(latestFlow.id, latestFlow.version, method, useLlm, consent);
        const rc = latestFlow.rootCause;
        if (rc?.current) {
          updatedMap[method] = {
            system: rc.system?.items ?? rc.current.items,
            current: rc.current.items,
            generator: rc.generator,
            note: rc.note,
            generatedAt: rc.generatedAt,
          };
        }
      }
      return { latestFlow, updatedMap };
    });

    if (outcome) {
      setResultsByMethod(outcome.updatedMap);
      saveResultsByMethod(outcome.latestFlow.id, outcome.updatedMap);
      onSaved(outcome.latestFlow, false);
    }
  };

  const hasAnySystem = selectedMethods.some((m) => (resultsByMethod[m]?.system?.length ?? 0) > 0) || Boolean(flow.rootCause?.system);

  const resetAll = async () => {
    const nextMap: ResultsByMethod = { ...resultsByMethod };
    for (const method of selectedMethods) {
      const state = nextMap[method];
      if (state?.system) {
        nextMap[method] = { ...state, current: [...state.system] };
      }
    }

    if (flow.rootCause?.system) {
      const saved = await run({}, () => resetRootCause(flow.id, flow.version));
      if (saved) {
        const rc = saved.rootCause;
        if (rc?.current) {
          nextMap[rc.current.method] = {
            system: rc.system?.items ?? rc.current.items,
            current: rc.current.items,
            generator: rc.generator,
            note: rc.note,
            generatedAt: rc.generatedAt,
          };
        }
        setResultsByMethod(nextMap);
        saveResultsByMethod(saved.id, nextMap);
        onSaved(saved, false);
      }
      return;
    }

    setResultsByMethod(nextMap);
    saveResultsByMethod(flow.id, nextMap);
  };

  const submit = async () => {
    const check: FieldErrors = {};
    if (selectedMethods.length === 0) {
      check.methods = 'กรุณาเลือกวิธีวิเคราะห์สาเหตุอย่างน้อย 1 วิธี';
    }

    const analyses: RootCauseAnalysis[] = selectedMethods.map((method) => {
      const items = resultsByMethod[method]?.current ?? [];
      return {
        method,
        items: items.map((it, i) => (method === 'FIVE_WHYS' ? { ...it, level: i + 1 } : it)),
      };
    });

    for (const analysis of analyses) {
      const methodErrors = validateRootCause(analysis);
      for (const [k, msg] of Object.entries(methodErrors)) {
        check[`${analysis.method}.${k}`] = msg;
      }
    }

    const primaryAnalysis = analyses[0];
    const saved = await run(check, async () => {
      if (!primaryAnalysis) return null;
      const afterRootCause = await saveRootCause(flow.id, flow.version, primaryAnalysis);
      const autoCauses = buildAutoConfirmedCauses(afterRootCause, analyses);
      return saveCauses(afterRootCause.id, afterRootCause.version, autoCauses);
    });

    if (saved) {
      saveSelectedMethods(saved.id, selectedMethods);
      saveResultsByMethod(saved.id, resultsByMethod);
      onSaved(saved, true);
    }
  };

  const addItemForMethod = (method: RootCauseMethod) => {
    const items = resultsByMethod[method]?.current ?? [];
    setMethodItems(method, [
      ...items,
      blankItem(method, nextId(`rc-${method.toLowerCase()}-u`, items.map((i) => i.id)), items.length + 1),
    ]);
  };

  const patchItemForMethod = (method: RootCauseMethod, index: number, patch: Partial<RootCauseItem>) => {
    const items = resultsByMethod[method]?.current ?? [];
    setMethodItems(
      method,
      items.map((it, j) => (j === index ? editItem(it, patch) : it)),
    );
  };

  const removeItemForMethod = (method: RootCauseMethod, index: number) => {
    const items = resultsByMethod[method]?.current ?? [];
    setMethodItems(
      method,
      items.filter((_, j) => j !== index),
    );
  };

  const methodErr = (method: RootCauseMethod, i: number, k: string) =>
    errors[`${method}.items[${String(i)}].${k}`];

  const renderTextField = (
    method: RootCauseMethod,
    i: number,
    it: RootCauseItem,
    k: 'cause' | 'question' | 'answer' | 'failureMode' | 'effect',
    label: string,
  ) => {
    const e = methodErr(method, i, k);
    return (
      <label className={`field${e ? ' field-error' : ''}`}>
        <span>{label}</span>
        <textarea
          data-testid={`rc-${method}-${k}-${String(i)}`}
          rows={3}
          value={it[k] ?? ''}
          maxLength={500}
          aria-invalid={e ? true : undefined}
          onChange={(ev) => {
            patchItemForMethod(method, i, { [k]: ev.target.value });
          }}
        />
        {e && <small className="error-text">{e}</small>}
      </label>
    );
  };

  const renderScoreField = (
    method: RootCauseMethod,
    i: number,
    it: RootCauseItem,
    k: 'severity' | 'occurrence' | 'detection',
    label: string,
  ) => {
    const e = methodErr(method, i, k);
    return (
      <label className={`field${e ? ' field-error' : ''}`}>
        <span>{label} (1–10)</span>
        <input
          type="number"
          min={1}
          max={10}
          step={1}
          className="cell-input num"
          data-testid={`rc-${method}-${k}-${String(i)}`}
          value={it[k] ?? ''}
          aria-invalid={e ? true : undefined}
          onChange={(ev) => {
            patchItemForMethod(method, i, { [k]: ev.target.value === '' ? null : Number(ev.target.value) });
          }}
        />
        {e && <small className="error-text">{e}</small>}
      </label>
    );
  };

  return (
    <section className="flow-step" aria-labelledby="step6-h" data-testid="step6">
      <h2 id="step6-h">ขั้นที่ 6: วิเคราะห์สาเหตุราก</h2>
      <StepErrors errors={errors} keys={['methods', 'llmConsent', 'step', 'analysis']} />

      <fieldset disabled={!flow.canEdit} className="stack">
        {/* Multi-select Checkbox Cards matching Step 1 TechniqueSelector */}
        <fieldset
          className="technique-selector"
          aria-describedby={errors.methods ? 'rc-methods-err' : undefined}
          aria-invalid={errors.methods ? true : undefined}
          data-testid="rc-method-selector"
        >
          <legend>วิธีวิเคราะห์สาเหตุราก — เลือกได้มากกว่า 1 วิธี *</legend>
          <div className="technique-card-grid">
            {ROOT_CAUSE_METHODS.map((option) => {
              const checked = selectedMethods.includes(option.id);
              return (
                <label
                  key={option.id}
                  className={`technique-card${checked ? ' technique-card-selected' : ''}`}
                  data-testid={`rc-method-card-${option.id}`}
                >
                  <input
                    type="checkbox"
                    data-testid={`rc-method-${option.id}`}
                    checked={checked}
                    onChange={() => {
                      toggleMethod(option.id);
                    }}
                  />
                  <span className="technique-card-body">
                    <span className="technique-card-title">{option.label}</span>
                    <span className="technique-card-desc">{option.description}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {errors.methods && (
            <small id="rc-methods-err" className="error-text" data-testid="rc-methods-error">
              {errors.methods}
            </small>
          )}
        </fieldset>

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

        {/* Single Unified Action Bar */}
        <div className="button-row" data-testid="rc-unified-actions">
          <button
            type="button"
            className="btn btn-primary"
            data-testid="rc-generate-all"
            disabled={busy || selectedMethods.length === 0}
            aria-busy={busy || undefined}
            onClick={() => {
              void generateAll();
            }}
          >
            {busy ? 'กำลังสร้างทั้งหมด…' : 'ให้ระบบสร้างทั้งหมด'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="rc-reset"
            disabled={busy || !hasAnySystem}
            onClick={() => {
              void resetAll();
            }}
            title="กลับเป็นค่าที่ระบบสร้างครั้งล่าสุดทั้งหมด"
          >
            Reset เป็นค่าที่ระบบสร้าง
          </button>
        </div>

        {/* Stacked Output Sections for All Selected Methods */}
        {selectedMethods.length === 0 ? (
          <p className="banner banner-warning" data-testid="rc-no-methods">
            กรุณาเลือกวิธีวิเคราะห์สาเหตุรากอย่างน้อย 1 วิธีด้านบน
          </p>
        ) : (
          <div className="stack technique-outputs" data-testid="rc-method-outputs">
            {selectedMethods.map((method) => {
              const state = resultsByMethod[method];
              const items = state?.current ?? [];
              const sectionError = errors[`${method}.items`];

              return (
                <section
                  key={method}
                  className="card technique-output-card"
                  aria-labelledby={`rc-sec-${method}`}
                  data-testid={`rc-output-${method}`}
                >
                  <header className="technique-output-head">
                    <div>
                      <h3 id={`rc-sec-${method}`}>{METHOD_LABEL[method]}</h3>
                      <p className="muted">
                        {state?.generatedAt
                          ? `สร้างโดย ${state.generator ? SOURCE_LABEL[state.generator] : 'ระบบ'} เมื่อ ${formatDateTime(state.generatedAt)}`
                          : 'ยังไม่ได้สร้างอัตโนมัติ — กด “ให้ระบบสร้างทั้งหมด” หรือเพิ่มรายการเอง'}
                      </p>
                    </div>
                    <div className="button-row">
                      <span className="technique-badge">{items.length} รายการ</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        data-testid={`rc-add-${method}`}
                        onClick={() => {
                          addItemForMethod(method);
                        }}
                      >
                        + เพิ่มรายการ
                      </button>
                    </div>
                  </header>

                  {state?.note && (
                    <p className="hint" data-testid={`rc-note-${method}`}>
                      {state.note}
                    </p>
                  )}

                  {sectionError && (
                    <p className="banner banner-danger" role="alert">
                      {sectionError}
                    </p>
                  )}

                  {items.length === 0 ? (
                    <p className="muted" data-testid={`rc-empty-${method}`}>
                      ยังไม่มีรายการสำหรับ {METHOD_LABEL[method]} — กด “ให้ระบบสร้างทั้งหมด” ด้านบน หรือ “+ เพิ่มรายการ”
                    </p>
                  ) : (
                    <ol className="stack" data-testid={`rc-items-${method}`}>
                      {items.map((it, i) => (
                        <li
                          key={it.id}
                          className={`rc-item rc-item-${method.toLowerCase()}`}
                          data-testid={`rc-item-${method}-${String(i)}`}
                        >
                          <div className="rc-meta">
                            <span>
                              {method === 'FIVE_WHYS' ? `Why ${String(i + 1)}` : `#${String(i + 1)}`}{' '}
                              <span className="pill">
                                {it.source ? SOURCE_LABEL[it.source] : '-'}
                              </span>
                              {method === 'FMEA' && <span className="pill"> RPN {it.rpn ?? '-'}</span>}
                            </span>
                            <button
                              type="button"
                              className="btn btn-link"
                              data-testid={`rc-delete-${method}-${String(i)}`}
                              aria-label={`ลบรายการที่ ${String(i + 1)} ของ ${METHOD_LABEL[method]}`}
                              onClick={() => {
                                removeItemForMethod(method, i);
                              }}
                            >
                              ลบ
                            </button>
                          </div>

                          {method === 'FISHBONE' && (
                            <>
                              <label className={`field${methodErr(method, i, 'category') ? ' field-error' : ''}`}>
                                <span>กิ่ง 6M</span>
                                <select
                                  data-testid={`rc-${method}-category-${String(i)}`}
                                  value={it.category ?? ''}
                                  onChange={(e) => {
                                    patchItemForMethod(method, i, {
                                      category: (e.target.value || null) as FishboneCategory | null,
                                    });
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
                              {renderTextField(method, i, it, 'cause', 'สาเหตุ')}
                            </>
                          )}

                          {method === 'FIVE_WHYS' && (
                            <>
                              {renderTextField(method, i, it, 'question', 'คำถาม (ทำไม?)')}
                              {renderTextField(method, i, it, 'answer', 'คำตอบ')}
                            </>
                          )}

                          {method === 'FMEA' && (
                            <>
                              {renderTextField(method, i, it, 'failureMode', 'รูปแบบความล้มเหลว')}
                              {renderTextField(method, i, it, 'effect', 'ผลกระทบ')}
                              {renderTextField(method, i, it, 'cause', 'สาเหตุ')}
                              {renderScoreField(method, i, it, 'severity', 'S')}
                              {renderScoreField(method, i, it, 'occurrence', 'O')}
                              {renderScoreField(method, i, it, 'detection', 'D')}
                            </>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </fieldset>

      <StepNav
        step={6}
        busy={busy}
        canEdit={flow.canEdit}
        onBack={onBack}
        primaryLabel="บันทึกและไปขั้นมาตรการแก้ไข"
        onPrimary={() => {
          void submit();
        }}
      />
    </section>
  );
}
