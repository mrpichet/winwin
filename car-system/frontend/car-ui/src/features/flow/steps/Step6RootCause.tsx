import { useMemo, useState } from 'react';
import { generateRootCause, resetRootCause, saveCauses, saveRootCause } from '../../../api/flowApi';
import { useToast } from '../../../app/toast';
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
import { readStorageJson, writeStorageJson } from '../../../lib/storage';
import { FLOW_STORAGE_KEYS } from '../flowConstants';
import { type FieldErrors } from '../flowValidation';
import { StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';
import { flushWorkspaceSync } from '../flowWorkspaceSync';
import { emitWorkspaceChanged } from '../workspaceSyncBus';
import { CarInformationSection } from './step6/CarInformationSection';
import { CarSummaryDetailTable } from './step6/CarSummaryDetailTable';
import { FishboneDiagramSection } from './step6/FishboneDiagramSection';
import { FiveWhysWaterfallSection } from './step6/FiveWhysWaterfallSection';
import { FmeaGroupedTableSection } from './step6/FmeaGroupedTableSection';
import { Step6MethodSelector } from './step6/Step6MethodSelector';
import { validateStep6Completion } from './step6/step6Validation';
import {
  buildInitialFishboneDetails,
  buildInitialFiveWhysDetails,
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

const MANDATORY_RC_METHOD: RootCauseMethod = 'FMEA';
const VALID_METHODS = new Set<string>(ROOT_CAUSE_METHODS.map((m) => m.id));

function normalizeSelectedMethods(methods: readonly RootCauseMethod[]): RootCauseMethod[] {
  const uniqueOptional: RootCauseMethod[] = [];
  for (const m of methods) {
    if (m !== MANDATORY_RC_METHOD && VALID_METHODS.has(m) && !uniqueOptional.includes(m)) {
      uniqueOptional.push(m);
    }
  }
  return [MANDATORY_RC_METHOD, ...uniqueOptional];
}

function loadSelectedMethods(flowId: string, fallback: RootCauseMethod): RootCauseMethod[] {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step6Methods}${flowId}`);
  if (!Array.isArray(parsed)) return normalizeSelectedMethods([fallback]);
  const valid = parsed.filter((item): item is RootCauseMethod => typeof item === 'string' && VALID_METHODS.has(item));
  return normalizeSelectedMethods(valid.length > 0 ? valid : [fallback]);
}

function saveSelectedMethods(flowId: string, methods: readonly RootCauseMethod[]): void {
  writeStorageJson(`${FLOW_STORAGE_KEYS.step6Methods}${flowId}`, normalizeSelectedMethods(methods));
  emitWorkspaceChanged(flowId);
}

function loadMetaByMethod(flow: FlowDetail): MetaByMethod {
  let stored: MetaByMethod = {};
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step6Meta}${flow.id}`);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    stored = parsed;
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
  writeStorageJson(`${FLOW_STORAGE_KEYS.step6Meta}${flowId}`, meta);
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
  const fallbackMethod: RootCauseMethod = flow.rootCause?.current?.method ?? MANDATORY_RC_METHOD;
  const categories = useMemo(() => getSelectedProblemCategories(flow), [flow]);

  const backendItemsFor = (m: RootCauseMethod) =>
    flow.rootCause?.current?.method === m ? flow.rootCause.current.items : [];

  const [selectedMethods, setSelectedMethods] = useState<RootCauseMethod[]>(() =>
    loadSelectedMethods(flow.id, fallbackMethod),
  );
  const [activeTab, setActiveTab] = useState<RootCauseMethod>(() => selectedMethods[0] ?? MANDATORY_RC_METHOD);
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
  const [showValidationSummary, setShowValidationSummary] = useState(false);
  const toast = useToast();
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
  const allUsedActionProposals = useMemo(
    () => [
      ...fishboneDetails.flatMap((r) => r.actionProposals ?? []),
      ...fiveWhysDetails.flatMap((r) => r.actionProposals ?? []),
      ...fmeaRows.flatMap((r) => r.actionProposals),
    ],
    [fishboneDetails, fiveWhysDetails, fmeaRows],
  );

  const liveValidation = useMemo(
    () =>
      validateStep6Completion({
        selectedMethods,
        fishboneDiagrams,
        fishboneDetails,
        fiveWhysState,
        fiveWhysDetails,
        fmeaRows,
        fmeaSelectedInStep4,
      }),
    [
      selectedMethods,
      fishboneDiagrams,
      fishboneDetails,
      fiveWhysState,
      fiveWhysDetails,
      fmeaRows,
      fmeaSelectedInStep4,
    ],
  );

  const toggleMethod = (id: RootCauseMethod) => {
    if (id === MANDATORY_RC_METHOD) return;
    setSelectedMethods((prev) => {
      const next = normalizeSelectedMethods(
        prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id],
      );
      saveSelectedMethods(flow.id, next);
      if (!next.includes(activeTab)) {
        setActiveTab(next[0] ?? MANDATORY_RC_METHOD);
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
    updateFmea([
      ...fmeaRows,
      {
        id: `fmea-${String(Date.now())}-${nextNum}`,
        processStep: '',
        processActivity: '',
        failureMode: '',
        effect: '',
        severity: 0,
        cause: '',
        occurrence: 0,
        detection: 0,
        actionProposals: [],
        recalcSeverity: null,
        recalcOccurrence: null,
        recalcDetection: null,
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
      categories.forEach((cat, idx) => {
        const group = flow.groups.find((g) => g.id === cat.groupId);
        const ids = new Set(group?.problemIds ?? []);
        const problemNames = flow.problems
          .filter((p) => ids.has(p.id))
          .map((p) => p.name)
          .filter((n) => n.trim().length > 0);
        nextFishbone[cat.groupId] = createFishboneDiagramFromItems(cat.groupId, cat.name, items, {
          useProvidedItems: idx === 0 && categories.length === 1 && items.length > 0,
          problemNames,
        });
      });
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
      if (selectedMethods.includes('FISHBONE')) {
        updateFishboneDetails(buildInitialFishboneDetails(outcome.latestFlow, outcome.nextFishbone));
      }
      if (selectedMethods.includes('FIVE_WHYS')) {
        updateFiveWhysDetails(buildInitialFiveWhysDetails(outcome.latestFlow, outcome.nextFiveWhys));
      }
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
    const report = validateStep6Completion({
      selectedMethods,
      fishboneDiagrams,
      fishboneDetails,
      fiveWhysState,
      fiveWhysDetails,
      fmeaRows,
      fmeaSelectedInStep4,
    });

    if (!report.isValid) {
      setShowValidationSummary(true);
      if (report.firstIncompleteMethod) {
        setActiveTab(report.firstIncompleteMethod);
      }
      const firstResult = report.methodResults[0];
      const summaryMessage = firstResult
        ? `กรุณากรอกข้อมูล ${firstResult.label} ให้ครบถ้วน (${firstResult.issues[0] ?? 'ยังมีช่องที่ยังไม่ครบ'})`
        : (report.generalIssues[0] ?? 'กรุณากรอกข้อมูลการวิเคราะห์สาเหตุรากให้ครบถ้วนก่อนไปขั้นถัดไป');
      toast.show(summaryMessage, 'error', 5000);
      return;
    }

    setShowValidationSummary(false);

    const check: FieldErrors = {};
    if (selectedMethods.length === 0) {
      check.methods = 'กรุณาเลือกวิธีวิเคราะห์สาเหตุอย่างน้อย 1 วิธี';
    }

    const analyses: RootCauseAnalysis[] = selectedMethods.map((method) => {
      if (method === 'FISHBONE') {
        const items = fishboneDiagramsToRootCauseItems(fishboneDiagrams);
        return {
          method,
          items: items.length > 0
            ? items
            : [{ id: 'rc-fb-draft', source: 'USER_ADDED', category: 'METHOD', cause: 'บันทึกร่าง Fishbone', level: null, question: null, answer: null, failureMode: null, effect: null, severity: null, occurrence: null, detection: null, rpn: null }],
        };
      }
      if (method === 'FIVE_WHYS') {
        const items = fiveWhysToRootCauseItems(fiveWhysState);
        return {
          method,
          items: items.length > 0
            ? items
            : [{ id: 'rc-5w-draft', source: 'USER_ADDED', category: null, cause: null, level: 1, question: 'ทำไม? (ขั้นที่ 1)', answer: 'บันทึกร่าง 5 Whys', failureMode: null, effect: null, severity: null, occurrence: null, detection: null, rpn: null }],
        };
      }
      const items = fmeaRowsToRootCauseItems(fmeaRows).map((it) => ({
        ...it,
        failureMode: it.failureMode?.trim() ? it.failureMode : '—',
        cause: it.cause?.trim() ? it.cause : '—',
        severity: it.severity && it.severity >= 1 ? it.severity : 1,
        occurrence: it.occurrence && it.occurrence >= 1 ? it.occurrence : 1,
        detection: it.detection && it.detection >= 1 ? it.detection : 1,
      }));
      return {
        method,
        items: items.length > 0
          ? items
          : [{ id: 'rc-fmea-draft', source: 'USER_ADDED', category: null, cause: '—', level: null, question: null, answer: null, failureMode: '—', effect: '', severity: 1, occurrence: 1, detection: 1, rpn: 1 }],
      };
    });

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
      <h2 id="step6-h">ขั้นตอนที่ 2 : วิเคราะห์สาเหตุของปัญหาและนำเสนอวิธีแก้ (Analyze Root Cause &amp; Propose Action Proposals)</h2>
      <StepErrors errors={errors} keys={['methods', 'llmConsent', 'step', 'analysis']} />

      <fieldset disabled={!flow.canEdit} className="stack">
        {/* Multi-select Checkbox Cards matching Step 1 TechniqueSelector */}
        <Step6MethodSelector
          options={ROOT_CAUSE_METHODS}
          selected={selectedMethods}
          error={errors.methods}
          onToggle={toggleMethod}
        />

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

        {/* CAR Information & CAR Team Member Header (collapsible, shared above all 3 methods) */}
        <CarInformationSection
          flowCode={formatCarCode(flow.code)}
          state={carInfo}
          canEdit={flow.canEdit}
          onChange={updateCarInfo}
        />

        {/* Validation Summary Banner when user attempts to proceed with incomplete methods */}
        {showValidationSummary && !liveValidation.isValid && (
          <div
            className="banner banner-danger step6-validation-banner"
            role="alert"
            data-testid="step6-validation-summary"
          >
            <p className="step6-validation-banner-title">
              กรุณากรอกข้อมูลการวิเคราะห์สาเหตุรากให้ครบทุกวิธีที่เลือกก่อนไปขั้นถัดไป:
            </p>
            <ul className="step6-validation-list">
              {liveValidation.generalIssues.map((msg, idx) => (
                <li key={`gen-${String(idx)}`}>{msg}</li>
              ))}
              {liveValidation.methodResults.map((res) => (
                <li key={res.method} data-testid={`step6-validation-item-${res.method}`}>
                  <button
                    type="button"
                    className="step6-validation-jump"
                    onClick={() => {
                      setActiveTab(res.method);
                    }}
                  >
                    {res.label}
                  </button>
                  <span>: {res.issues.join(' • ')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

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
                const methodIssues = liveValidation.issuesByMethod[method] ?? [];
                const isIncomplete = methodIssues.length > 0;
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
                    className={`rc-tab-btn${isActive ? ' rc-tab-btn-active' : ''}${showValidationSummary && isIncomplete ? ' rc-tab-btn-incomplete' : ''}`}
                    data-testid={`rc-tab-${method}`}
                    onClick={() => {
                      setActiveTab(method);
                    }}
                  >
                    <span>{METHOD_LABEL[method]}</span>
                    <span className="rc-tab-count">{countLabel}</span>
                    {isIncomplete && (
                      <span
                        className="rc-tab-warn-dot"
                        data-testid={`rc-tab-warn-${method}`}
                        title={`ข้อมูลยังไม่ครบถ้วน: ${methodIssues.join(', ')}`}
                        aria-label={`ข้อมูล ${METHOD_LABEL[method]} ยังไม่ครบถ้วน`}
                      />
                    )}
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
                          เชื่อมข้อมูล S, O, E จากขั้นที่ 4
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
                        existingActionProposals={allUsedActionProposals}
                        canEdit={flow.canEdit}
                        onChange={updateFishboneDetails}
                      />
                    </div>
                  )}

                  {method === 'FIVE_WHYS' && (
                    <div className="stack">
                      <FiveWhysWaterfallSection
                        flowCode={formatCarCode(flow.code)}
                        categories={categories}
                        state={fiveWhysState}
                        canEdit={flow.canEdit}
                        onChange={updateFiveWhys}
                      />
                      <CarSummaryDetailTable
                        flowId={flow.id}
                        testIdPrefix="five-whys"
                        defaultTopic={categories[0]?.name ?? flow.title}
                        defaultActionLevel={defaultSummaryLevel}
                        rows={fiveWhysDetails}
                        existingActionProposals={allUsedActionProposals}
                        canEdit={flow.canEdit}
                        onChange={updateFiveWhysDetails}
                      />
                    </div>
                  )}

                  {method === 'FMEA' && (
                    <FmeaGroupedTableSection
                      flowId={flow.id}
                      rows={fmeaRows}
                      existingActionProposals={allUsedActionProposals}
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
        onBack={() => {
          void flushWorkspaceSync(flow.id, flow.level, flow.scope.projectCodes).finally(onBack);
        }}
        primaryLabel="ขั้นตอนต่อไป"
        onPrimary={() => {
          void submit();
        }}
      />
    </section>
  );
}
