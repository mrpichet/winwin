import { useState } from 'react';
import { createFlow, saveScope } from '../../../api/flowApi';
import { TECHNIQUE_LABEL, type FlowDetail, type ScopeInput, type ScopeMode, type Technique } from '../../../api/flowTypes';
import type { CarLevel } from '../../../api/types';
import { FormField } from '../../../components/FormField';
import { ErrorState, Skeleton } from '../../../components/States';
import { useAsync, useErrorText } from '../../../lib/hooks';
import { validateScope } from '../flowValidation';
import { listProjects, StepErrors, StepNav, useStepSave } from '../stepKit';

/**
 * ค่าเริ่มต้นของฟอร์มขั้นที่ 1.
 * @param flow flow เดิม (null = สร้างใหม่)
 * @returns ค่าในฟอร์ม
 */
function initial(flow: FlowDetail | null): ScopeInput {
  // Step 1: แก้ไข → ใช้ค่าเดิม, สร้างใหม่ → ค่าว่าง
  if (flow) {
    return { title: flow.title, technique: flow.technique, ...flow.scope };
  }
  return { title: '', level: 'PROJECT', mode: 'PROJECTS', projectCodes: [], from: null, to: null, technique: 'PARETO' };
}

/**
 * ขั้นที่ 1: ชื่อ ระดับ (Organization/Project) ขอบเขต (หลายโครงการ หรือช่วงวันที่) และเทคนิค (Pareto/Hypothesis).
 * @param props flow เดิม (null = สร้างใหม่) และ callback เมื่อบันทึก
 * @returns JSX
 */
export function Step1Scope({
  flow,
  canEdit = true,
  canCreateOrganization = true,
  onSaved,
}: {
  flow: FlowDetail | null;
  canEdit?: boolean;
  canCreateOrganization?: boolean;
  onSaved: (flow: FlowDetail, next: boolean) => void;
}) {
  // Step 1: state และรายชื่อโครงการ
  const [form, setForm] = useState<ScopeInput>(() => initial(flow));
  const projects = useAsync((s) => listProjects(s), []);
  const loadError = useErrorText(projects.error);
  const { busy, errors, run } = useStepSave();
  const set = (patch: Partial<ScopeInput>) => {
    setForm((f) => ({ ...f, ...patch }));
  };
  // Step 2: เปลี่ยนระดับ → ปรับวิธีกำหนดขอบเขตให้ถูกต้อง
  const setLevel = (level: CarLevel) => {
    set(level === 'PROJECT' ? { level, mode: 'PROJECTS', projectCodes: form.projectCodes.slice(0, 1) } : { level });
  };
  const toggleProject = (code: string) => {
    set({ projectCodes: form.projectCodes.includes(code) ? form.projectCodes.filter((c) => c !== code) : [...form.projectCodes, code] });
  };
  // Step 3: บันทึก (ส่งเฉพาะช่องที่ใช้กับวิธีที่เลือก)
  const submit = async () => {
    const body: ScopeInput = {
      ...form,
      title: form.title.trim(),
      projectCodes: form.mode === 'PROJECTS' ? form.projectCodes : [],
      from: form.mode === 'DATE_RANGE' ? form.from : null,
      to: form.mode === 'DATE_RANGE' ? form.to : null,
    };
    const saved = await run(validateScope(body), () => (flow ? saveScope(flow.id, flow.version, body) : createFlow(body)));
    if (saved) onSaved(saved, true);
  };
  // Step 4: render
  if (projects.loading && !projects.data) return <Skeleton rows={6} />;
  if (loadError) return <ErrorState message={loadError} onRetry={projects.reload} />;
  const list = projects.data ?? [];
  return (
    <section className="flow-step" aria-labelledby="step1-h" data-testid="step1">
      <h2 id="step1-h">ขั้นที่ 1: ขอบเขตและเทคนิค</h2>
      {flow && (
        <p className="hint">
          ถ้าเปลี่ยนขอบเขต ระบบจะดึงปัญหาในขอบเขตใหม่และล้างการจัดกลุ่ม/ผลวิเคราะห์ของขั้นถัดไป
        </p>
      )}
      <StepErrors errors={errors} keys={['level', 'mode', 'step']} />
      {!flow && form.level === 'ORGANIZATION' && !canCreateOrganization && (
        <p className="banner banner-warning" role="note" data-testid="organization-create-permission">
          Organization CAR สร้างได้เฉพาะ EPG หรือผู้ดูแลระบบ กรุณาเปลี่ยนผู้ใช้ในเมนู “ทำงานในนามของ” หรือเลือก Project CAR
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
        <fieldset className="choice-row">
          <legend>ระดับ CAR *</legend>
          <label>
            <input type="radio" name="level" data-testid="level-org" checked={form.level === 'ORGANIZATION'} onChange={() => { setLevel('ORGANIZATION'); }} />
            Organization CAR (หลายโครงการ หรือช่วงวันที่)
          </label>
          <label>
            <input type="radio" name="level" data-testid="level-project" checked={form.level === 'PROJECT'} onChange={() => { setLevel('PROJECT'); }} />
            Project CAR (1 โครงการ)
          </label>
        </fieldset>
        {form.level === 'ORGANIZATION' && (
          <fieldset className="choice-row">
            <legend>วิธีกำหนดขอบเขต *</legend>
            {(['PROJECTS', 'DATE_RANGE'] as ScopeMode[]).map((m) => (
              <label key={m}>
                <input
                  type="radio"
                  name="mode"
                  data-testid={`mode-${m}`}
                  checked={form.mode === m}
                  onChange={() => {
                    set({ mode: m });
                  }}
                />
                {m === 'PROJECTS' ? 'เลือกหลายโครงการ (≥ 2)' : 'ช่วงวันที่ (ทุกโครงการ)'}
              </label>
            ))}
          </fieldset>
        )}
        {form.mode === 'PROJECTS' && form.level === 'PROJECT' && (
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
        {form.mode === 'PROJECTS' && form.level === 'ORGANIZATION' && (
          <fieldset className="choice-row" aria-describedby={errors.projectCodes ? 'proj-err' : undefined} aria-invalid={errors.projectCodes ? true : undefined}>
            <legend>โครงการ (เลือกอย่างน้อย 2) *</legend>
            {list.map((p) => (
              <label key={p.code}>
                <input
                  type="checkbox"
                  data-testid={`project-${p.code}`}
                  checked={form.projectCodes.includes(p.code)}
                  onChange={() => {
                    toggleProject(p.code);
                  }}
                />
                {p.code} · {p.name}
              </label>
            ))}
            {errors.projectCodes && (
              <small id="proj-err" className="error-text">
                {errors.projectCodes}
              </small>
            )}
          </fieldset>
        )}
        {form.mode === 'DATE_RANGE' && (
          <div className="form-grid">
            <FormField label="วันเริ่ม" required error={errors.from}>
              <input
                type="date"
                data-testid="range-from"
                value={form.from ?? ''}
                onChange={(e) => {
                  set({ from: e.target.value || null });
                }}
              />
            </FormField>
            <FormField label="วันสิ้นสุด" required error={errors.to}>
              <input
                type="date"
                data-testid="range-to"
                value={form.to ?? ''}
                onChange={(e) => {
                  set({ to: e.target.value || null });
                }}
              />
            </FormField>
          </div>
        )}
        <fieldset className="choice-row">
          <legend>เทคนิควิเคราะห์ (ขั้นที่ 4) *</legend>
          {(['PARETO', 'HYPOTHESIS'] as Technique[]).map((t) => (
            <label key={t}>
              <input
                type="radio"
                name="technique"
                data-testid={`technique-${t}`}
                checked={form.technique === t}
                onChange={() => {
                  set({ technique: t });
                }}
              />
              {TECHNIQUE_LABEL[t]}
            </label>
          ))}
        </fieldset>
      </fieldset>
      <StepNav
        step={1}
        busy={busy}
        canEdit={canEdit && (flow !== null || form.level !== 'ORGANIZATION' || canCreateOrganization)}
        primaryLabel={flow ? 'บันทึกและไปขั้นถัดไป' : 'สร้างและไปขั้นถัดไป'}
        onPrimary={() => void submit()}
      />
    </section>
  );
}
