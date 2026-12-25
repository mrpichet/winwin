import { useEffect, useRef, useState } from 'react';
import {
  createFlow,
  saveCalculation,
  saveGroups,
  saveProblems,
  saveScope,
  saveSelection,
} from '../../../api/flowApi';
import type { FlowDetail, ScopeInput } from '../../../api/flowTypes';
import type { CarLevel } from '../../../api/types';
import { FormField } from '../../../components/FormField';
import { ErrorState, Skeleton } from '../../../components/States';
import { useAsync, useErrorText } from '../../../lib/hooks';
import {
  DEFAULT_ANALYSIS_TECHNIQUES,
  loadSelectedTechniques,
  normalizeSelectedTechniques,
  saveSelectedTechniques,
  type AnalysisTechnique,
} from '../analysisTechniques';
import { ProjectMultiSelect } from '../components/ProjectMultiSelect';
import { SingleProblemFields } from '../components/SingleProblemFields';
import { TechniqueSelector } from '../components/TechniqueSelector';
import { FLOW_CATEGORIES, type FlowCategory } from '../flowCategories';
import { hasErrors, validateScope } from '../flowValidation';
import { flushWorkspaceSync } from '../flowWorkspaceSync';
import {
  defaultStep1Metadata,
  loadStep1Metadata,
  PROBLEM_TYPE_LABEL,
  PROCESS_OPTIONS,
  saveStep1Metadata,
  type ProblemType,
  type ProcessType,
  type Step1Metadata,
} from '../step1Metadata';
import { listProjects, StepErrors, StepNav, useStepSave } from '../stepKit';
import { useAutoSave } from '../useAutoSave';

/**
 * ค่าเริ่มต้นของฟอร์มขั้นที่ 1 (ล็อกระดับ CAR อัตโนมัติตาม Database ที่เข้ามา).
 * @param flow flow เดิม (null = สร้างใหม่)
 * @param initialCategory หมวดหมู่ตั้งต้นเมื่อสร้างใหม่
 * @returns ค่าในฟอร์ม
 */
function initial(flow: FlowDetail | null, initialCategory?: FlowCategory): ScopeInput {
  if (flow) {
    return {
      title: flow.title,
      level: flow.level,
      mode: 'PROJECTS',
      projectCodes: flow.scope.projectCodes,
      from: null,
      to: null,
      technique: flow.technique,
    };
  }
  const level: CarLevel = initialCategory ? FLOW_CATEGORIES[initialCategory].defaultLevel : 'ORGANIZATION';
  return { title: '', level, mode: 'PROJECTS', projectCodes: [], from: null, to: null, technique: 'PARETO' };
}

/**
 * ขั้นที่ 1: ชื่อ CAR, โครงการ, Problem Type, Process และเทคนิควิเคราะห์ (เลือกได้หลายรายการ).
 * ระดับ CAR ถูกล็อกอัตโนมัติตาม Database ที่เข้ามา (Organization / Project / Product & Service).
 */
export function Step1Scope({
  flow,
  initialCategory,
  canEdit = true,
  canCreateOrganization = true,
  selectedTechniques: initialSelectedTechniques,
  onTechniquesSaved,
  onMetadataSaved,
  onAutoSaved,
  onSaved,
}: {
  flow: FlowDetail | null;
  initialCategory?: FlowCategory;
  canEdit?: boolean;
  canCreateOrganization?: boolean;
  selectedTechniques?: readonly AnalysisTechnique[];
  onTechniquesSaved?: (techniques: AnalysisTechnique[]) => void;
  onMetadataSaved?: (meta: Step1Metadata) => void;
  onAutoSaved?: (flow: FlowDetail) => void;
  onSaved: (flow: FlowDetail, next: boolean) => void;
}) {
  // Step 1: state ของฟอร์ม, metadata ขั้นที่ 1 และเทคนิคที่เลือก
  const [form, setForm] = useState<ScopeInput>(() => initial(flow, initialCategory));
  const [meta, setMeta] = useState<Step1Metadata>(() => {
    if (flow) {
      const loaded = loadStep1Metadata(flow.id, flow.level, flow.scope.projectCodes);
      return {
        ...loaded,
        periodFrom: loaded.periodFrom || flow.scope.from || '',
        periodTo: loaded.periodTo || flow.scope.to || '',
      };
    }
    return defaultStep1Metadata(form.level);
  });
  const [selectedTechniques, setSelectedTechniques] = useState<AnalysisTechnique[]>(() => {
    if (initialSelectedTechniques) return normalizeSelectedTechniques(initialSelectedTechniques);
    return flow ? loadSelectedTechniques(flow.id) : [...DEFAULT_ANALYSIS_TECHNIQUES];
  });

  const projects = useAsync((s) => listProjects(s), []);
  const loadError = useErrorText(projects.error);
  const { busy, errors, run } = useStepSave();
  const versionRef = useRef(flow?.version ?? 0);
  useEffect(() => {
    if (flow) versionRef.current = flow.version;
  }, [flow]);

  const isOrganization = form.level === 'ORGANIZATION';
  const isSingleProblem = !isOrganization && meta.problemType === 'SINGLE_PROBLEM';
  const periodInvalid = Boolean(meta.periodFrom && meta.periodTo && meta.periodTo < meta.periodFrom);
  const periodToError = periodInvalid ? 'Date to ต้องไม่ก่อน Date from' : errors.periodTo;

  const autoSave = useAutoSave<{
    form: ScopeInput;
    meta: Step1Metadata;
    techniques: AnalysisTechnique[];
  }>({
    enabled: Boolean(flow && canEdit),
    debounceMs: 650,
    onSave: async (payload) => {
      if (!flow) return;
      const hasFullPeriod = Boolean(payload.meta.periodFrom && payload.meta.periodTo);
      const useDateRangeAllProjects =
        payload.form.level === 'ORGANIZATION' && payload.form.projectCodes.length === 0 && hasFullPeriod;
      const body: ScopeInput = {
        ...payload.form,
        title: payload.form.title.trim(),
        mode: useDateRangeAllProjects ? 'DATE_RANGE' : 'PROJECTS',
        projectCodes: useDateRangeAllProjects ? [] : payload.form.projectCodes,
        from: hasFullPeriod ? payload.meta.periodFrom : null,
        to: hasFullPeriod ? payload.meta.periodTo : null,
        technique: 'PARETO',
      };
      const normalizedTechs = normalizeSelectedTechniques(payload.techniques);
      saveSelectedTechniques(flow.id, normalizedTechs);
      onTechniquesSaved?.(normalizedTechs);
      saveStep1Metadata(flow.id, { ...payload.meta, selectedProjects: body.projectCodes });
      onMetadataSaved?.({ ...payload.meta, selectedProjects: body.projectCodes });
      if (hasErrors(validateScope(body, normalizedTechs, payload.meta.process, { from: payload.meta.periodFrom, to: payload.meta.periodTo }))) {
        return;
      }
      const saved = await saveScope(flow.id, versionRef.current, body);
      versionRef.current = saved.version;
      onAutoSaved?.(saved);
    },
  });

  const set = (patch: Partial<ScopeInput>, immediate = false) => {
    setForm((f) => {
      const next = { ...f, ...patch };
      if (immediate) autoSave.saveNow({ form: next, meta, techniques: selectedTechniques });
      else autoSave.scheduleDebounced({ form: next, meta, techniques: selectedTechniques });
      return next;
    });
  };

  const updateMeta = (patch: Partial<Step1Metadata>, immediate = false) => {
    setMeta((prev) => {
      const next = { ...prev, ...patch };
      if (immediate) autoSave.saveNow({ form, meta: next, techniques: selectedTechniques });
      else autoSave.scheduleDebounced({ form, meta: next, techniques: selectedTechniques });
      return next;
    });
  };

  const updateTechniques = (next: AnalysisTechnique[]) => {
    const normalized = normalizeSelectedTechniques(next);
    setSelectedTechniques(normalized);
    autoSave.saveNow({ form, meta, techniques: normalized });
  };

  const selectProblemType = (nextType: ProblemType) => {
    if (isOrganization) return;
    updateMeta({ problemType: nextType }, true);
  };

  // Step 2: บันทึก (ตรวจข้อมูล, บันทึก backend และซิงก์ metadata + selectedTechniques)
  // กรณี Single Problem: auto-fill ขั้น 2–5 ลง backend อัตโนมัติเพื่อให้ข้ามไปวิเคราะห์สาเหตุรากได้ทันที
  const submit = async () => {
    const hasFullPeriod = Boolean(meta.periodFrom && meta.periodTo);
    const useDateRangeAllProjects = isOrganization && form.projectCodes.length === 0 && hasFullPeriod;
    const body: ScopeInput = {
      ...form,
      title: form.title.trim(),
      mode: useDateRangeAllProjects ? 'DATE_RANGE' : 'PROJECTS',
      projectCodes: useDateRangeAllProjects ? [] : form.projectCodes,
      from: hasFullPeriod ? meta.periodFrom : null,
      to: hasFullPeriod ? meta.periodTo : null,
      technique: 'PARETO',
    };
    const validationErrors = validateScope(
      body,
      isSingleProblem ? undefined : selectedTechniques,
      meta.process,
      { from: meta.periodFrom, to: meta.periodTo },
    );

    await autoSave.flush();
    const saved = await run(validationErrors, async () => {
      let current = flow ? await saveScope(flow.id, versionRef.current, body) : await createFlow(body);

      if (isSingleProblem) {
        const problemName = (meta.singleProblemName ?? '').trim() || body.title;
        const problemCategory = (meta.singleProblemCategory ?? '').trim() || problemName;
        const problemDesc = (meta.singleProblemDescription ?? '').trim() || null;
        const rawFreq = Number(meta.singleProblemFrequency ?? '1');
        const freq = Number.isInteger(rawFreq) && rawFreq >= 1 && rawFreq <= 1_000_000 ? rawFreq : 1;
        const projectCode = body.projectCodes[0] ?? '';

        current = await saveProblems(
          current.id,
          current.version,
          [
            {
              id: 'p-single-1',
              name: problemName,
              category: problemCategory,
              projectCode,
              description: problemDesc,
              frequency: freq,
              weight: 5,
            },
          ],
          current.columnOrder,
        );
        current = await saveGroups(current.id, current.version, [
          { id: 'g-single-1', name: problemCategory, problemIds: ['p-single-1'], origin: 'USER' },
        ]);
        current = await saveCalculation(current.id, current.version, 'PARETO', current.alpha, {
          'g-single-1': 5,
        });
        current = await saveSelection(current.id, current.version, ['g-single-1'], null);
      }

      return current;
    });

    if (saved) {
      const nextMeta: Step1Metadata = {
        problemType: isOrganization ? 'PROBLEM_COLLECTION' : meta.problemType,
        process: meta.process,
        selectedProjects: body.projectCodes,
        periodFrom: meta.periodFrom,
        periodTo: meta.periodTo,
        singleProblemName: meta.singleProblemName ?? '',
        singleProblemCategory: meta.singleProblemCategory ?? '',
        singleProblemDescription: meta.singleProblemDescription ?? '',
        singleProblemFrequency: meta.singleProblemFrequency ?? '1',
      };
      if (!isSingleProblem) {
        const normalizedTechniques = normalizeSelectedTechniques(selectedTechniques);
        saveSelectedTechniques(saved.id, normalizedTechniques);
        onTechniquesSaved?.(normalizedTechniques);
      }
      saveStep1Metadata(saved.id, nextMeta);
      onMetadataSaved?.(nextMeta);
      await flushWorkspaceSync(saved.id, saved.level, body.projectCodes);
      onSaved(saved, true);
    }
  };

  // Step 3: render
  if (projects.loading && !projects.data) return <Skeleton rows={6} />;
  if (loadError) return <ErrorState message={loadError} onRetry={projects.reload} />;
  const list = projects.data ?? [];

  const levelBadgeLabel =
    !flow && initialCategory === 'product_service'
      ? 'Product & Service CAR'
      : isOrganization
        ? 'Organization CAR'
        : 'Project CAR';

  return (
    <section className="flow-step" aria-labelledby="step1-h" data-testid="step1">
      <div className="level-badge-row">
        <h2 id="step1-h">ขั้นตอนที่ 0 : วิเคราะห์สาเหตุที่แท้จริงของปัญหา (Initial CAR)</h2>
        <span className="level-badge" data-testid="locked-level-badge">
          {levelBadgeLabel}
        </span>
      </div>

      {flow && (
        <p className="hint">
          ถ้าเปลี่ยนขอบเขต ระบบจะดึงปัญหาในขอบเขตใหม่และล้างการจัดกลุ่ม/ผลวิเคราะห์ของขั้นถัดไป
        </p>
      )}
      <StepErrors errors={errors} keys={['level', 'mode', 'step']} />
      {!flow && isOrganization && !canCreateOrganization && (
        <p className="banner banner-warning" role="note" data-testid="organization-create-permission">
          Organization CAR สร้างได้เฉพาะ EPG หรือผู้ดูแลระบบ กรุณาเปลี่ยนผู้ใช้ในเมนู “ทำงานในนามของ”
        </p>
      )}

      <fieldset disabled={!canEdit} className="stack">
        <FormField label="ชื่อ CAR" required error={errors.title}>
          <input
            type="text"
            data-testid="flow-title"
            value={form.title}
            maxLength={200}
            onChange={(e) => {
              set({ title: e.target.value });
            }}
          />
        </FormField>

        <FormField label="Product (ถ้ามี)">
          <input
            type="text"
            data-testid="flow-product"
            placeholder="ระบุชื่อผลิตภัณฑ์ / ระบบงาน (ไม่บังคับ)"
            value={meta.product ?? ''}
            maxLength={100}
            onChange={(e) => {
              setMeta((prev) => ({ ...prev, product: e.target.value }));
            }}
          />
        </FormField>

        {isOrganization ? (
          <ProjectMultiSelect
            projects={list}
            selected={form.projectCodes}
            onChange={(nextCodes) => {
              set({ projectCodes: nextCodes });
            }}
            error={errors.projectCodes}
            disabled={!canEdit}
          />
        ) : (
          <FormField label="โครงการ" required error={errors.projectCodes}>
            <select
              data-testid="project-select"
              value={form.projectCodes[0] ?? ''}
              onChange={(e) => {
                set({ projectCodes: e.target.value ? [e.target.value] : [] });
              }}
            >
              <option value="">— เลือกโครงการ —</option>
              {list.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}

        <fieldset className="period-fieldset" data-testid="period-section">
          <legend>Project Data Period</legend>
          <div className="form-grid">
            <FormField label="Date From" error={errors.periodFrom}>
              <input
                type="date"
                data-testid="period-from"
                value={meta.periodFrom}
                onChange={(e) => {
                  setMeta((prev) => ({ ...prev, periodFrom: e.target.value }));
                }}
              />
            </FormField>
            <FormField label="Date To" error={periodToError}>
              <input
                type="date"
                data-testid="period-to"
                min={meta.periodFrom || undefined}
                value={meta.periodTo}
                aria-invalid={periodToError ? true : undefined}
                onChange={(e) => {
                  setMeta((prev) => ({ ...prev, periodTo: e.target.value }));
                }}
              />
            </FormField>
          </div>
          {isOrganization && !periodInvalid && (
            <p className="hint" data-testid="period-all-projects-hint">
              หากระบุ Period (Date from – Date to) โดยไม่เลือกโครงการ ระบบจะดึงปัญหาจากทุกโครงการในช่วงวันที่นั้นให้อัตโนมัติ
            </p>
          )}
        </fieldset>

        <fieldset className="problem-type-fieldset" data-testid="problem-type-section">
          <legend>ประเภทปัญหา (Problem Type) *</legend>
          <div className="problem-type-grid">
            {(['SINGLE_PROBLEM', 'PROBLEM_COLLECTION'] as const).map((type) => {
              const checked = meta.problemType === type;
              const locked = isOrganization || !canEdit;
              return (
                <label
                  key={type}
                  className={`problem-type-card${checked ? ' problem-type-card-selected' : ''}${locked ? ' problem-type-locked' : ''}`}
                  data-testid={`problem-type-card-${type}`}
                >
                  <input
                    type="checkbox"
                    data-testid={`problem-type-${type}`}
                    checked={checked}
                    disabled={locked}
                    onChange={() => {
                      selectProblemType(type);
                    }}
                  />
                  <span>{PROBLEM_TYPE_LABEL[type]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <FormField label="Process" required error={errors.process}>
          <select
            data-testid="process-select"
            value={meta.process ?? ''}
            aria-invalid={errors.process ? true : undefined}
            onChange={(e) => {
              const value = e.target.value;
              setMeta((prev) => ({ ...prev, process: value ? (value as ProcessType) : null }));
            }}
          >
            <option value="">— เลือก Process —</option>
            {PROCESS_OPTIONS.map((proc) => (
              <option key={proc} value={proc}>
                {proc}
              </option>
            ))}
          </select>
        </FormField>

        {isSingleProblem ? (
          <SingleProblemFields
            meta={meta}
            onChange={(patch) => {
              setMeta((prev) => ({ ...prev, ...patch }));
            }}
          />
        ) : (
          <TechniqueSelector
            selected={selectedTechniques}
            onChange={updateTechniques}
            error={errors.techniques}
            disabled={!canEdit}
          />
        )}
      </fieldset>

      <StepNav
        step={1}
        busy={busy}
        canEdit={canEdit && !periodInvalid && (flow !== null || !isOrganization || canCreateOrganization)}
        primaryLabel="ขั้นตอนต่อไป"
        onPrimary={() => void submit()}
      />
    </section>
  );
}
