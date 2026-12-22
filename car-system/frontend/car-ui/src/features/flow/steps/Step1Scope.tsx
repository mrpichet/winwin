import { useState } from 'react';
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
  saveSelectedTechniques,
  type AnalysisTechnique,
} from '../analysisTechniques';
import { ProjectMultiSelect } from '../components/ProjectMultiSelect';
import { TechniqueSelector } from '../components/TechniqueSelector';
import { FLOW_CATEGORIES, type FlowCategory } from '../flowCategories';
import { validateScope } from '../flowValidation';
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
  onSaved,
}: {
  flow: FlowDetail | null;
  initialCategory?: FlowCategory;
  canEdit?: boolean;
  canCreateOrganization?: boolean;
  selectedTechniques?: readonly AnalysisTechnique[];
  onTechniquesSaved?: (techniques: AnalysisTechnique[]) => void;
  onMetadataSaved?: (meta: Step1Metadata) => void;
  onSaved: (flow: FlowDetail, next: boolean) => void;
}) {
  // Step 1: state ของฟอร์ม, metadata ขั้นที่ 1 และเทคนิคที่เลือก
  const [form, setForm] = useState<ScopeInput>(() => initial(flow, initialCategory));
  const [meta, setMeta] = useState<Step1Metadata>(() =>
    flow
      ? loadStep1Metadata(flow.id, flow.level, flow.scope.projectCodes)
      : defaultStep1Metadata(form.level),
  );
  const [selectedTechniques, setSelectedTechniques] = useState<AnalysisTechnique[]>(() => {
    if (initialSelectedTechniques) return [...initialSelectedTechniques];
    return flow ? loadSelectedTechniques(flow.id) : [...DEFAULT_ANALYSIS_TECHNIQUES];
  });

  const projects = useAsync((s) => listProjects(s), []);
  const loadError = useErrorText(projects.error);
  const { busy, errors, run } = useStepSave();

  const isOrganization = form.level === 'ORGANIZATION';
  const isSingleProblem = !isOrganization && meta.problemType === 'SINGLE_PROBLEM';
  const periodInvalid = Boolean(meta.periodFrom && meta.periodTo && meta.periodTo < meta.periodFrom);
  const periodToError = periodInvalid ? 'Date to ต้องไม่ก่อน Date from' : errors.periodTo;

  const set = (patch: Partial<ScopeInput>) => {
    setForm((f) => ({ ...f, ...patch }));
  };

  const selectProblemType = (nextType: ProblemType) => {
    if (isOrganization) return;
    setMeta((prev) => ({ ...prev, problemType: nextType }));
  };

  // Step 2: บันทึก (ตรวจข้อมูล, บันทึก backend และซิงก์ metadata + selectedTechniques)
  // กรณี Single Problem: auto-fill ขั้น 2–5 ลง backend อัตโนมัติเพื่อให้ข้ามไปวิเคราะห์สาเหตุรากได้ทันที
  const submit = async () => {
    const body: ScopeInput = {
      ...form,
      title: form.title.trim(),
      mode: 'PROJECTS',
      projectCodes: form.projectCodes,
      from: null,
      to: null,
      technique: 'PARETO',
    };
    const validationErrors = validateScope(
      body,
      isSingleProblem ? undefined : selectedTechniques,
      meta.process,
      { from: meta.periodFrom, to: meta.periodTo },
    );

    const saved = await run(validationErrors, async () => {
      let current = flow ? await saveScope(flow.id, flow.version, body) : await createFlow(body);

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
        saveSelectedTechniques(saved.id, selectedTechniques);
        onTechniquesSaved?.(selectedTechniques);
      }
      saveStep1Metadata(saved.id, nextMeta);
      onMetadataSaved?.(nextMeta);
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
        <h2 id="step1-h">ขั้นที่ 1: ขอบเขตและเทคนิค</h2>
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
          <legend>Period</legend>
          <div className="form-grid">
            <FormField label="Date from" error={errors.periodFrom}>
              <input
                type="date"
                data-testid="period-from"
                value={meta.periodFrom}
                onChange={(e) => {
                  setMeta((prev) => ({ ...prev, periodFrom: e.target.value }));
                }}
              />
            </FormField>
            <FormField label="Date to" error={periodToError}>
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
          {isOrganization && (
            <p className="hint" data-testid="problem-type-org-hint">
              Organization CAR ใช้โหมด Problem Collection เสมอ
            </p>
          )}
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
          <fieldset className="card stack single-problem-box" data-testid="single-problem-section">
            <legend>รายละเอียดปัญหาเดี่ยว (Single Problem)</legend>
            <p className="hint">
              โหมด Single Problem ทราบปัญหาเป้าหมายแล้ว — หลังบันทึก ระบบจะพาไปยังหน้า <strong>วิเคราะห์สาเหตุราก</strong> เพื่อเลือกเครื่องมือ (Fishbone / 5 Whys / FMEA) ทันทีโดยข้ามขั้นคัดเลือกปัญหา
            </p>
            <div className="form-grid">
              <FormField label="ชื่อปัญหา (Problem Statement)">
                <input
                  type="text"
                  data-testid="single-problem-name"
                  placeholder="เว้นว่างเพื่อใช้ชื่อเดียวกับชื่อ CAR"
                  value={meta.singleProblemName ?? ''}
                  maxLength={200}
                  onChange={(e) => {
                    setMeta((prev) => ({ ...prev, singleProblemName: e.target.value }));
                  }}
                />
              </FormField>
              <FormField label="หมวดหมู่ปัญหา (Category)">
                <input
                  type="text"
                  data-testid="single-problem-category"
                  placeholder="เช่น Requirement, Testing, Deployment"
                  value={meta.singleProblemCategory ?? ''}
                  maxLength={200}
                  onChange={(e) => {
                    setMeta((prev) => ({ ...prev, singleProblemCategory: e.target.value }));
                  }}
                />
              </FormField>
              <FormField label="ความถี่ / ค่าตั้งต้น (Baseline)">
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  step={1}
                  data-testid="single-problem-frequency"
                  value={meta.singleProblemFrequency ?? '1'}
                  onChange={(e) => {
                    setMeta((prev) => ({ ...prev, singleProblemFrequency: e.target.value }));
                  }}
                />
              </FormField>
            </div>
            <FormField label="รายละเอียดปัญหา (ไม่บังคับ)">
              <textarea
                rows={2}
                data-testid="single-problem-description"
                placeholder="อธิบายบริบทหรือผลกระทบของปัญหาเบื้องต้น"
                value={meta.singleProblemDescription ?? ''}
                maxLength={2000}
                onChange={(e) => {
                  setMeta((prev) => ({ ...prev, singleProblemDescription: e.target.value }));
                }}
              />
            </FormField>
          </fieldset>
        ) : (
          <TechniqueSelector
            selected={selectedTechniques}
            onChange={setSelectedTechniques}
            error={errors.techniques}
            disabled={!canEdit}
          />
        )}
      </fieldset>

      <StepNav
        step={1}
        busy={busy}
        canEdit={canEdit && !periodInvalid && (flow !== null || !isOrganization || canCreateOrganization)}
        primaryLabel={
          isSingleProblem
            ? flow
              ? 'บันทึกและไปวิเคราะห์สาเหตุราก'
              : 'สร้างและไปวิเคราะห์สาเหตุราก'
            : flow
              ? 'บันทึกและไปขั้นถัดไป'
              : 'สร้างและไปขั้นถัดไป'
        }
        onPrimary={() => void submit()}
      />
    </section>
  );
}
