import { useMemo, useState } from 'react';
import { generateRootCause, resetRootCause, saveCauses, saveRootCause } from '../../../api/flowApi';
import {
  formatCarCode,
  METHOD_LABEL,
  SOURCE_LABEL,
  type ConfirmedCause,
  type FlowDetail,
  type ItemSource,
  type RootCauseAnalysis,
  type RootCauseItem,
  type RootCauseMethod,
} from '../../../api/flowTypes';
import { formatDateTime } from '../../../lib/date';
import { validateRootCause, type FieldErrors } from '../flowValidation';
import { StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';
import { emitWorkspaceChanged } from '../workspaceSyncBus';
import { CarInformationSection } from './step6/CarInformationSection';
import { CarSummaryDetailTable } from './step6/CarSummaryDetailTable';
import { FishboneDiagramSection } from './step6/FishboneDiagramSection';
import { FiveWhysWaterfallSection } from './step6/FiveWhysWaterfallSection';
import { FmeaGroupedTableSection } from './step6/FmeaGroupedTableSection';
import {
  createFishboneDiagramFromItems,
  createFiveWhysFromItems,
  createFmeaRowsFromItems,
  fishboneDiagramsToRootCauseItems,
  fiveWhysToRootCauseItems,
  fmeaRowsToRootCauseItems,
  getSelectedProblemCategories,
  isFmeaSelectedInStep4,
  loadCarInformation,
  loadFishboneDetails,
  loadFishboneDiagrams,
  loadFiveWhysDetails,
  loadFiveWhysState,
  loadFmeaRows,
  saveCarInformation,
  saveFishboneDetails,
  saveFishboneDiagrams,
  saveFiveWhysDetails,
  saveFiveWhysState,
  saveFmeaRows,
  syncFmeaRowsToStep4,
  type CarInformationState,
  type CarSummaryDetailRow,
  type FishboneByGroup,
  type FiveWhysState,
  type FmeaTableRow,
} from './step6/step6Storage';
import { loadFmeaScores } from './step4/step4Storage';

interface RootCauseMethodOption {
  id: RootCauseMethod;
  label: string;
  description: string;
}

interface MethodMetaState {
  system: RootCauseItem[] | null;
  generator: ItemSource | null;
  note: string | null;
  generatedAt: string | null;
}

type MetaByMethod = Partial<Record<RootCauseMethod, MethodMetaState>>;

const ROOT_CAUSE_METHODS: readonly RootCauseMethodOption[] = [
  {
    id: 'FISHBONE',
    label: 'Fishbone (6M)',
    description: 'แผนผังก้างปลาแยกสาเหตุตาม 6M (1 แผนผังต่อ 1 หมวดปัญหาที่เลือกในขั้นที่ 5)',
  },
  {
    id: 'FIVE_WHYS',
    label: '5 Whys',
    description: 'แผนภาพขั้นบันได (Stepped Chevron Waterfall) สืบค้นสาเหตุรากต่อเนื่อง',
  },
  {
    id: 'FMEA',
    label: 'FMEA',
    description: 'ตาราง FMEA แบบแบ่งกลุ่มหัวข้อ (Failure / Root Cause / Preventive & Mitigation) พร้อมลิงก์ AP',
  },
] as const;

const VALID_METHODS = new Set<string>(ROOT_CAUSE_METHODS.map((m) => m.id));
const METHODS_STORAGE_PREFIX = 'car-flow:step6:methods:';
const META_STORAGE_PREFIX = 'car-flow:step6:meta:';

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
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

function loadMetaByMethod(flow: FlowDetail): MetaByMethod {
  let stored: MetaByMethod = {};
  try {
    const raw = window.localStorage.getItem(`${META_STORAGE_PREFIX}${flow.id}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        stored = parsed;
      }
    }
  } catch {
    stored = {};
  }

  const rc = flow.rootCause;
  if (rc?.current && !stored[rc.current.method]) {
    stored = {
      ...stored,
      [rc.current.method]: {
        system: rc.system?.method === rc.current.method ? rc.system.items : null,
        generator: rc.generator,
        note: rc.note,
        generatedAt: rc.generatedAt,
      },
    };
  }
  return stored;
}

function saveMetaByMethod(flowId: string, meta: MetaByMethod): void {
  try {
    window.localStorage.setItem(`${META_STORAGE_PREFIX}${flowId}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
  emitWorkspaceChanged(flowId);
}

/**
 * รายการว่างของแต่ละวิธี (คง export ไว้เพื่อความเข้ากันได้กับ unit tests เดิม).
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
 * แก้ไขรายการ (คง export ไว้เพื่อความเข้ากันได้กับ unit tests เดิม).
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
 * ขั้นที่ 6: วิเคราะห์สาเหตุราก — Fishbone (6M) Visual Diagram, 5 Whys Chevron Waterfall, และ FMEA Grouped Table.
 */
export function Step6RootCause({ flow, onSaved, onBack }: StepProps) {
  const fallbackMethod: RootCauseMethod = flow.rootCause?.current?.method ?? 'FISHBONE';
  const categories = useMemo(() => getSelectedProblemCategories(flow), [flow]);

  const backendItemsFor = (m: RootCauseMethod) =>
    flow.rootCause?.current?.method === m ? flow.rootCause.current.items : [];

  const [selectedMethods, setSelectedMethods] = useState<RootCauseMethod[]>(() =>
    loadSelectedMethods(flow.id, fallbackMethod),
  );
  const [activeTab, setActiveTab] = useState<RootCauseMethod>(() => selectedMethods[0] ?? fallbackMethod);
  const [metaByMethod, setMetaByMethod] = useState<MetaByMethod>(() => loadMetaByMethod(flow));
  const [carInfo, setCarInfo] = useState<CarInformationState>(() => loadCarInformation(flow));
  const [fishboneDiagrams, setFishboneDiagrams] = useState<FishboneByGroup>(() =>
    loadFishboneDiagrams(flow, backendItemsFor('FISHBONE')),
  );
  const [fishboneDetails, setFishboneDetails] = useState<CarSummaryDetailRow[]>(() =>
    loadFishboneDetails(flow, fishboneDiagrams),
  );
  const [fiveWhysState, setFiveWhysState] = useState<FiveWhysState>(() =>
    loadFiveWhysState(flow, backendItemsFor('FIVE_WHYS')),
  );
  const [fiveWhysDetails, setFiveWhysDetails] = useState<CarSummaryDetailRow[]>(() =>
    loadFiveWhysDetails(flow, fiveWhysState),
  );
  const [fmeaRows, setFmeaRows] = useState<FmeaTableRow[]>(() =>
    loadFmeaRows(flow, backendItemsFor('FMEA')),
  );
  const [useLlm, setUseLlm] = useState(false);
  const [consent, setConsent] = useState(false);
  const { busy, errors, run } = useStepSave();

  const effectiveTab: RootCauseMethod | null =
    selectedMethods.length === 0
      ? null
      : selectedMethods.includes(activeTab)
        ? activeTab
        : (selectedMethods[0] ?? null);

  const fmeaSelectedInStep4 = useMemo(() => isFmeaSelectedInStep4(flow.id), [flow.id]);
  const fmeaSyncedFromStep4 = useMemo(
    () => fmeaSelectedInStep4 && Object.keys(loadFmeaScores(flow.id)).length > 0,
    [flow.id, fmeaSelectedInStep4],
  );
  const defaultSummaryLevel = flow.level === 'ORGANIZATION' ? 'Organization' : 'Project';

  const toggleMethod = (id: RootCauseMethod) => {
    setSelectedMethods((prev) => {
      const next = prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id];
      saveSelectedMethods(flow.id, next);
      if (next.length > 0 && !next.includes(activeTab)) {
        const first = next[0];
        if (first) setActiveTab(first);
      }
      return next;
    });
  };

  const updateCarInfo = (next: CarInformationState) => {
    setCarInfo(next);
    saveCarInformation(flow.id, next);
  };

  const updateFishbone = (next: FishboneByGroup) => {
    setFishboneDiagrams(next);
    saveFishboneDiagrams(flow.id, next);
  };

  const updateFishboneDetails = (next: CarSummaryDetailRow[]) => {
    setFishboneDetails(next);
    saveFishboneDetails(flow.id, next);
  };

  const updateFiveWhys = (next: FiveWhysState) => {
    setFiveWhysState(next);
    saveFiveWhysState(flow.id, next);
  };

  const updateFiveWhysDetails = (next: CarSummaryDetailRow[]) => {
    setFiveWhysDetails(next);
    saveFiveWhysDetails(flow.id, next);
  };

  const updateFmea = (next: FmeaTableRow[]) => {
    setFmeaRows(next);
    saveFmeaRows(flow.id, next);
    syncFmeaRowsToStep4(flow, next);
  };

  const addFmeaRow = () => {
    const nextNum = String(fmeaRows.length + 1).padStart(2, '0');
    const matchedCat = categories[fmeaRows.length % Math.max(1, categories.length)];
    const step4Entry =
      matchedCat && isFmeaSelectedInStep4(flow.id) ? loadFmeaScores(flow.id)[matchedCat.groupId] : undefined;
    updateFmea([
      ...fmeaRows,
      {
        id: `fmea-${String(Date.now())}-${nextNum}`,
        groupId: matchedCat?.groupId,
        processStep: matchedCat?.name ?? flow.title,
        failureMode: '',
        effect: '',
        severity: step4Entry?.severity ?? 5,
        cause: '',
        occurrence: step4Entry?.occurrence ?? 5,
        detection: step4Entry?.detection ?? 5,
        actionProposals: [],
      },
    ]);
  };

  const applyGeneratedItems = (
    method: RootCauseMethod,
    items: readonly RootCauseItem[],
    nextFishbone: FishboneByGroup,
    nextFiveWhys: { value: FiveWhysState },
    nextFmea: { value: FmeaTableRow[] },
  ) => {
    if (method === 'FISHBONE') {
      for (const cat of categories) {
        nextFishbone[cat.groupId] = createFishboneDiagramFromItems(cat.groupId, cat.name, items);
      }
    } else if (method === 'FIVE_WHYS') {
      nextFiveWhys.value = createFiveWhysFromItems(flow, items);
    } else {
      nextFmea.value = createFmeaRowsFromItems(flow, items);
    }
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
      const updatedMeta: MetaByMethod = { ...metaByMethod };
      const nextFishbone: FishboneByGroup = { ...fishboneDiagrams };
      const nextFiveWhys = { value: fiveWhysState };
      const nextFmea = { value: fmeaRows };

      for (const method of selectedMethods) {
        latestFlow = await generateRootCause(latestFlow.id, latestFlow.version, method, useLlm, consent);
        const rc = latestFlow.rootCause;
        if (rc?.current) {
          const items = rc.current.items;
          updatedMeta[method] = {
            system: rc.system?.items ?? items,
            generator: rc.generator,
            note: rc.note,
            generatedAt: rc.generatedAt,
          };
          applyGeneratedItems(method, items, nextFishbone, nextFiveWhys, nextFmea);
        }
      }
      return { latestFlow, updatedMeta, nextFishbone, nextFiveWhys: nextFiveWhys.value, nextFmea: nextFmea.value };
    });

    if (outcome) {
      setMetaByMethod(outcome.updatedMeta);
      saveMetaByMethod(outcome.latestFlow.id, outcome.updatedMeta);
      updateFishbone(outcome.nextFishbone);
      updateFiveWhys(outcome.nextFiveWhys);
      updateFmea(outcome.nextFmea);
      onSaved(outcome.latestFlow, false);
    }
  };

  const hasAnySystem =
    selectedMethods.some((m) => (metaByMethod[m]?.system?.length ?? 0) > 0) || Boolean(flow.rootCause?.system);

  const resetAll = async () => {
    const nextFishbone: FishboneByGroup = { ...fishboneDiagrams };
    const nextFiveWhys = { value: fiveWhysState };
    const nextFmea = { value: fmeaRows };

    for (const method of selectedMethods) {
      const sysItems = metaByMethod[method]?.system;
      if (sysItems) {
        applyGeneratedItems(method, sysItems, nextFishbone, nextFiveWhys, nextFmea);
      }
    }

    if (flow.rootCause?.system) {
      const saved = await run({}, () => resetRootCause(flow.id, flow.version));
      if (saved?.rootCause?.current) {
        applyGeneratedItems(
          saved.rootCause.current.method,
          saved.rootCause.current.items,
          nextFishbone,
          nextFiveWhys,
          nextFmea,
        );
        updateFishbone(nextFishbone);
        updateFiveWhys(nextFiveWhys.value);
        updateFmea(nextFmea.value);
        onSaved(saved, false);
      }
      return;
    }

    updateFishbone(nextFishbone);
    updateFiveWhys(nextFiveWhys.value);
    updateFmea(nextFmea.value);
  };

  const submit = async () => {
    const check: FieldErrors = {};
    if (selectedMethods.length === 0) {
      check.methods = 'กรุณาเลือกวิธีวิเคราะห์สาเหตุอย่างน้อย 1 วิธี';
    }

    const analyses: RootCauseAnalysis[] = selectedMethods.map((method) => {
      if (method === 'FISHBONE') {
        return { method, items: fishboneDiagramsToRootCauseItems(fishboneDiagrams) };
      }
      if (method === 'FIVE_WHYS') {
        return { method, items: fiveWhysToRootCauseItems(fiveWhysState) };
      }
      return { method, items: fmeaRowsToRootCauseItems(fmeaRows) };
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
      saveFishboneDiagrams(saved.id, fishboneDiagrams);
      saveFiveWhysState(saved.id, fiveWhysState);
      saveFmeaRows(saved.id, fmeaRows);
      onSaved(saved, true);
    }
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

        {/* CAR Information & CAR Team Member Header (shared above all 3 methods) */}
        <CarInformationSection state={carInfo} canEdit={flow.canEdit} onChange={updateCarInfo} />

        {/* Tabbed Output Area for Selected Methods */}
        {selectedMethods.length === 0 || !effectiveTab ? (
          <p className="banner banner-warning" data-testid="rc-no-methods">
            กรุณาเลือกวิธีวิเคราะห์สาเหตุรากอย่างน้อย 1 วิธีด้านบน
          </p>
        ) : (
          <div className="stack technique-outputs" data-testid="rc-method-outputs">
            <div className="rc-tab-bar" role="tablist" aria-label="แท็บผลวิเคราะห์สาเหตุราก" data-testid="rc-output-tabs">
              {selectedMethods.map((method) => {
                const isActive = effectiveTab === method;
                const countLabel =
                  method === 'FISHBONE'
                    ? `${String(categories.length)} แผนผัง`
                    : method === 'FIVE_WHYS'
                      ? `${String(fiveWhysState.steps.length)} ขั้น`
                      : `${String(fmeaRows.length)} รายการ`;
                return (
                  <button
                    key={method}
                    type="button"
                    role="tab"
                    id={`rc-tab-${method}`}
                    aria-selected={isActive}
                    aria-controls={`rc-panel-${method}`}
                    className={`rc-tab-btn${isActive ? ' rc-tab-btn-active' : ''}`}
                    data-testid={`rc-tab-${method}`}
                    onClick={() => {
                      setActiveTab(method);
                    }}
                  >
                    <span>{METHOD_LABEL[method]}</span>
                    <span className="rc-tab-count">{countLabel}</span>
                  </button>
                );
              })}
            </div>

            {(() => {
              const method = effectiveTab;
              const meta = metaByMethod[method];
              const sectionErrors = Object.entries(errors)
                .filter(([k]) => k.startsWith(`${method}.`))
                .map(([, msg]) => msg);

              const badgeText =
                method === 'FISHBONE'
                  ? `${String(categories.length)} แผนผัง`
                  : method === 'FIVE_WHYS'
                    ? `${String(fiveWhysState.steps.length)} ขั้น`
                    : `${String(fmeaRows.length)} รายการ`;

              return (
                <section
                  key={method}
                  id={`rc-panel-${method}`}
                  role="tabpanel"
                  aria-labelledby={`rc-tab-${method}`}
                  className="card technique-output-card"
                  data-testid={`rc-output-${method}`}
                >
                  <header className="technique-output-head">
                    <div>
                      <h3 id={`rc-sec-${method}`}>{METHOD_LABEL[method]}</h3>
                      <p className="muted">
                        {meta?.generatedAt
                          ? `สร้างโดย ${meta.generator ? SOURCE_LABEL[meta.generator] : 'ระบบ'} เมื่อ ${formatDateTime(meta.generatedAt)}`
                          : 'คลิกแก้ไขข้อความบนแผนภาพหรือตารางได้โดยตรง หรือกด “ให้ระบบสร้างทั้งหมด”'}
                      </p>
                    </div>
                    <div className="button-row">
                      {method === 'FMEA' && fmeaSyncedFromStep4 && (
                        <span className="pill pill-system" data-testid="fmea-step4-sync-badge">
                          เชื่อมข้อมูล S, O, D จากขั้นที่ 4
                        </span>
                      )}
                      <span className="technique-badge">{badgeText}</span>
                      {method === 'FMEA' && flow.canEdit && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          data-testid="rc-add-FMEA"
                          onClick={addFmeaRow}
                        >
                          + เพิ่มรายการ
                        </button>
                      )}
                    </div>
                  </header>

                  {meta?.note && (
                    <p className="hint" data-testid={`rc-note-${method}`}>
                      {meta.note}
                    </p>
                  )}

                  {sectionErrors.length > 0 && (
                    <div className="banner banner-danger" role="alert">
                      <ul className="inline-list">
                        {sectionErrors.slice(0, 3).map((msg, idx) => (
                          <li key={idx}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {method === 'FISHBONE' && (
                    <div className="stack">
                      <FishboneDiagramSection
                        flowCode={formatCarCode(flow.code)}
                        categories={categories}
                        diagrams={fishboneDiagrams}
                        canEdit={flow.canEdit}
                        onChange={updateFishbone}
                      />
                      <CarSummaryDetailTable
                        flowId={flow.id}
                        testIdPrefix="fishbone"
                        defaultTopic={categories[0]?.name ?? flow.title}
                        defaultActionLevel={defaultSummaryLevel}
                        rows={fishboneDetails}
                        canEdit={flow.canEdit}
                        onChange={updateFishboneDetails}
                      />
                    </div>
                  )}

                  {method === 'FIVE_WHYS' && (
                    <div className="stack">
                      <FiveWhysWaterfallSection
                        state={fiveWhysState}
                        canEdit={flow.canEdit}
                        onChange={updateFiveWhys}
                      />
                      <CarSummaryDetailTable
                        flowId={flow.id}
                        testIdPrefix="five-whys"
                        defaultTopic={fiveWhysState.problemStatement || flow.title}
                        defaultActionLevel={defaultSummaryLevel}
                        rows={fiveWhysDetails}
                        canEdit={flow.canEdit}
                        onChange={updateFiveWhysDetails}
                      />
                    </div>
                  )}

                  {method === 'FMEA' && (
                    <FmeaGroupedTableSection
                      flowId={flow.id}
                      rows={fmeaRows}
                      canEdit={flow.canEdit}
                      showPreventiveMitigation={fmeaSelectedInStep4}
                      onChange={updateFmea}
                    />
                  )}
                </section>
              );
            })()}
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
