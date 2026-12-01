import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, errorMessage } from '../../api/errors';
import { createCar, findDuplicates, getSettings, type CreateCarInput } from '../../api/endpoints';
import type { CarLevel, DuplicateCandidate, Priority } from '../../api/types';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { FormField } from '../../components/FormField';
import { ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { useAsync, useDebounced, useErrorText } from '../../lib/hooks';
import { LEVEL_LABEL, PRIORITY_LABEL } from '../../lib/labels';

const DRAFT_KEY = 'car.newCarDraft';
const STEPS = ['ข้อมูลทั่วไป', 'ข้อมูลปัญหา', 'ความสำคัญ', 'ตรวจสอบและบันทึก'] as const;

/** ค่าในฟอร์ม (ทุกช่องเป็นสตริงเพื่อผูกกับ input). */
interface FormState {
  carLevel: CarLevel | '';
  projectCode: string;
  carName: string;
  carOwnerId: string;
  team: string;
  process: string;
  priority: Priority;
  carCode: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  dataType: string;
  organizationalFocusId: string;
  description: string;
  remark: string;
  baselineRef: string;
  impact: string;
  frequency: string;
  risk: string;
  rationale: string;
  recurring: boolean;
}

const EMPTY: FormState = {
  carLevel: '',
  projectCode: '',
  carName: '',
  carOwnerId: '',
  team: '',
  process: '',
  priority: 'MEDIUM',
  carCode: '',
  periodLabel: '',
  periodStart: '',
  periodEnd: '',
  dataType: 'Problem',
  organizationalFocusId: '',
  description: '',
  remark: '',
  baselineRef: '',
  impact: '',
  frequency: '',
  risk: '',
  rationale: '',
  recurring: false,
};

/**
 * อ่านร่างที่บันทึกไว้ในเบราว์เซอร์.
 * @returns ค่าในฟอร์ม
 */
function loadDraft(): FormState {
  // Step 1: อ่าน localStorage อย่างปลอดภัย
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<FormState>) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/**
 * แปลงค่าตัวเลขจากช่องกรอก.
 * @param v ข้อความ
 * @returns ตัวเลขหรือ null
 */
function num(v: string): number | null {
  // Step 1: ว่าง = null
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * แปลงค่าในฟอร์มเป็นคำขอสร้าง CAR.
 * @param f ค่าในฟอร์ม
 * @returns คำขอ
 */
export function toCreateInput(f: FormState): CreateCarInput {
  // Step 1: คะแนนความสำคัญ (ต้องครบทั้ง 3 ค่าจึงส่ง)
  const impact = num(f.impact);
  const frequency = num(f.frequency);
  const risk = num(f.risk);
  const score =
    impact !== null && frequency !== null && risk !== null ? { impact, frequency, risk, rationale: f.rationale || null } : null;
  // Step 2: รวมเป็นคำขอ (สตริงว่าง → null)
  const orNull = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    carLevel: f.carLevel === '' ? null : f.carLevel,
    projectCode: f.carLevel === 'PROJECT' ? orNull(f.projectCode) : null,
    carName: f.carName.trim(),
    carOwnerId: orNull(f.carOwnerId),
    team: orNull(f.team),
    process: orNull(f.process),
    priority: f.priority,
    carCode: orNull(f.carCode),
    problemCollection: {
      periodLabel: orNull(f.periodLabel),
      periodStart: orNull(f.periodStart),
      periodEnd: orNull(f.periodEnd),
      dataType: orNull(f.dataType),
      organizationalFocusId: orNull(f.organizationalFocusId),
      remark: orNull(f.remark),
      description: orNull(f.description),
      baselineRef: orNull(f.baselineRef),
    },
    priorityScore: score,
    relatedCarIds: [],
    recurring: f.recurring,
  };
}

/**
 * หน้าสร้าง CAR แบบหลายขั้นตอน: บันทึกร่างในเบราว์เซอร์ และตรวจ CAR ที่อาจซ้ำระหว่างกรอก.
 * @returns JSX
 */
export function NewCarPage() {
  // Step 1: state
  const navigate = useNavigate();
  const toast = useToast();
  const { actor } = useSession();
  const settings = useAsync(() => getSettings(), []);
  const settingsErr = useErrorText(settings.error);
  const [form, setForm] = useState<FormState>(loadDraft);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dups, setDups] = useState<DuplicateCandidate[]>([]);
  // Step 2: บันทึกร่างอัตโนมัติ
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      // ไม่มีพื้นที่เก็บก็ข้าม
    }
  }, [form]);
  // Step 3: ตรวจ CAR ที่อาจซ้ำ (หน่วงเวลา)
  const dupKey = useDebounced(`${form.carName}|${form.description}`, 500);
  useEffect(() => {
    const [name = '', desc = ''] = dupKey.split('|');
    if (name.trim().length < 4 && desc.trim().length < 8) {
      setDups([]);
      return;
    }
    const ctrl = new AbortController();
    findDuplicates(name, desc, ctrl.signal)
      .then(setDups)
      .catch(() => {
        setDups([]);
      });
    return () => {
      ctrl.abort();
    };
  }, [dupKey]);
  /**
   * แก้ค่าหนึ่งช่อง.
   * @param k ชื่อช่อง
   * @param v ค่า
   */
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
  };
  // Step 4: บันทึก
  const submit = async () => {
    setBusy(true);
    setErrors({});
    try {
      const res = await createCar(toCreateInput(form));
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ข้าม
      }
      toast.show(`สร้าง ${res.car.carCode} เรียบร้อย (สถานะร่าง)`);
      void navigate(`/cars/${res.car.id}?tab=select`);
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors.length > 0) {
        setErrors(Object.fromEntries(e.fieldErrors.map((x) => [x.field.replace(/^problemCollection\./, ''), x.message])));
      }
      toast.show(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  if (settings.loading) return <Skeleton rows={6} />;
  if (settingsErr || !settings.data) return <ErrorState message={settingsErr ?? 'โหลดการตั้งค่าไม่สำเร็จ'} onRetry={settings.reload} />;
  const s = settings.data;
  const err = (k: string) => errors[k];
  // Step 5: render
  return (
    <div className="page">
      <h1>สร้าง CAR ใหม่</h1>
      <ol className="wizard-steps" aria-label="ขั้นตอนการกรอก">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : i === step ? 'current' : ''}>
            <button type="button" className="btn btn-link" onClick={() => { setStep(i); }}>
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      <p className="muted">ร่างจะถูกบันทึกในเบราว์เซอร์นี้อัตโนมัติจนกว่าจะกดบันทึก</p>
      {!actor && <p className="banner banner-warning">กรุณาเลือกผู้ใช้ "ทำงานในนามของ" ก่อนบันทึก</p>}
      <form
        className="card form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) setStep(step + 1);
          else void submit();
        }}
      >
        {step === 0 && (
          <fieldset>
            <legend>ข้อมูลทั่วไป</legend>
            <FormField label="ชื่อ CAR" required error={err('carName')}>
              <input value={form.carName} maxLength={200} onChange={(e) => { set('carName', e.target.value); }} />
            </FormField>
            <FormField label="ระดับ CAR" required error={err('carLevel')} hint="ระดับองค์กร: EPG อนุมัติการคัดเลือกปัญหา / ระดับโครงการ: PM อนุมัติ">
              <select value={form.carLevel} onChange={(e) => { set('carLevel', e.target.value as CarLevel | ''); }}>
                <option value="">— เลือก —</option>
                {(Object.keys(LEVEL_LABEL) as CarLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {LEVEL_LABEL[l]}
                  </option>
                ))}
              </select>
            </FormField>
            {form.carLevel === 'PROJECT' && (
              <FormField label="โครงการ" required error={err('projectCode')}>
                <select value={form.projectCode} onChange={(e) => { set('projectCode', e.target.value); }}>
                  <option value="">— เลือกโครงการ —</option>
                  {s.projects.filter((p) => p.active).map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <FormField label="เจ้าของ CAR (CAR Owner)" error={err('carOwnerId')}>
              <select value={form.carOwnerId} onChange={(e) => { set('carOwnerId', e.target.value); }}>
                <option value="">— เลือก —</option>
                {s.users.filter((u) => u.active).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="ทีม" error={err('team')}>
              <select value={form.team} onChange={(e) => { set('team', e.target.value); }}>
                <option value="">— เลือก —</option>
                {s.teams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="กระบวนการ" error={err('process')}>
              <select value={form.process} onChange={(e) => { set('process', e.target.value); }}>
                <option value="">— เลือก —</option>
                {s.processes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="ความสำคัญ">
              <select value={form.priority} onChange={(e) => { set('priority', e.target.value as Priority); }}>
                {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="รหัส CAR (ไม่บังคับ)" hint={`ว่างไว้เพื่อสร้างอัตโนมัติตามรูปแบบ ${s.carCodePattern}`} error={err('carCode')}>
              <input value={form.carCode} maxLength={50} onChange={(e) => { set('carCode', e.target.value); }} />
            </FormField>
          </fieldset>
        )}
        {step === 1 && (
          <fieldset>
            <legend>ข้อมูลการรวบรวมปัญหา (Problem Collection)</legend>
            <FormField label="คำอธิบายปัญหา (Problem statement)" required hint="จำเป็นก่อนส่ง CAR" error={err('description')}>
              <textarea rows={4} maxLength={4000} value={form.description} onChange={(e) => { set('description', e.target.value); }} />
            </FormField>
            <FormField label="ช่วงเวลา (ป้ายกำกับ)" hint="เช่น PPB#5 หรือ Q3/2569" error={err('periodLabel')}>
              <input value={form.periodLabel} onChange={(e) => { set('periodLabel', e.target.value); }} />
            </FormField>
            <FormField label="ตั้งแต่วันที่" error={err('periodStart')}>
              <input type="date" value={form.periodStart} onChange={(e) => { set('periodStart', e.target.value); }} />
            </FormField>
            <FormField label="ถึงวันที่" error={err('periodEnd')}>
              <input type="date" value={form.periodEnd} onChange={(e) => { set('periodEnd', e.target.value); }} />
            </FormField>
            <FormField label="ชนิดข้อมูล">
              <select value={form.dataType} onChange={(e) => { set('dataType', e.target.value); }}>
                {s.dataTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Organizational Focus" error={err('organizationalFocusId')}>
              <select value={form.organizationalFocusId} onChange={(e) => { set('organizationalFocusId', e.target.value); }}>
                <option value="">— ไม่ระบุ —</option>
                {s.organizationalFocus.filter((f) => f.active).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="อ้างอิง baseline" error={err('baselineRef')}>
              <input value={form.baselineRef} onChange={(e) => { set('baselineRef', e.target.value); }} />
            </FormField>
            <FormField label="หมายเหตุ" error={err('remark')}>
              <textarea rows={2} value={form.remark} onChange={(e) => { set('remark', e.target.value); }} />
            </FormField>
          </fieldset>
        )}
        {step === 2 && (
          <fieldset>
            <legend>คะแนนความสำคัญ (1–5)</legend>
            {(['impact', 'frequency', 'risk'] as const).map((k) => (
              <FormField key={k} label={k === 'impact' ? 'ผลกระทบ' : k === 'frequency' ? 'ความถี่' : 'ความเสี่ยง'} error={err(`priorityScore.${k}`)}>
                <input type="number" min={1} max={5} value={form[k]} onChange={(e) => { set(k, e.target.value); }} />
              </FormField>
            ))}
            <FormField label="เหตุผลของคะแนน">
              <textarea rows={2} value={form.rationale} onChange={(e) => { set('rationale', e.target.value); }} />
            </FormField>
            <label className="check">
              <input type="checkbox" checked={form.recurring} onChange={(e) => { set('recurring', e.target.checked); }} />
              เป็นปัญหาที่เคยเกิดซ้ำ
            </label>
          </fieldset>
        )}
        {step === 3 && (
          <section aria-label="ตรวจสอบข้อมูล">
            <h2>ตรวจสอบข้อมูล</h2>
            <dl className="dl">
              <dt>ชื่อ CAR</dt>
              <dd>{form.carName || '-'}</dd>
              <dt>ระดับ</dt>
              <dd>{form.carLevel ? LEVEL_LABEL[form.carLevel] : '-'}</dd>
              <dt>โครงการ</dt>
              <dd>{form.carLevel === 'PROJECT' ? form.projectCode || '-' : '-'}</dd>
              <dt>ปัญหา</dt>
              <dd className="pre">{form.description || '-'}</dd>
            </dl>
            <p className="muted">CAR จะถูกสร้างในสถานะ "ร่าง" ขั้นต่อไปคือเพิ่มปัญหาที่เสนอ (Problem Candidates) ในแท็บคัดเลือกปัญหา</p>
          </section>
        )}
        {dups.length > 0 && (
          <aside className="banner banner-warning" aria-live="polite">
            <strong>อาจซ้ำกับ CAR ที่มีอยู่:</strong>
            <ul>
              {dups.map((d) => (
                <li key={d.carId}>
                  <Link to={`/cars/${d.carId}`} target="_blank" rel="noopener noreferrer">
                    {d.carCode}
                  </Link>{' '}
                  {d.carName} <StatusBadge status={d.status} /> (คล้าย {Math.round(d.similarity * 100)}%)
                </li>
              ))}
            </ul>
          </aside>
        )}
        <div className="form-actions">
          {step > 0 && (
            <button type="button" className="btn" onClick={() => { setStep(step - 1); }}>
              ย้อนกลับ
            </button>
          )}
          <button
            type="button"
            className="btn btn-link"
            onClick={() => {
              setForm(EMPTY);
              setStep(0);
            }}
          >
            ล้างร่าง
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {step < STEPS.length - 1 ? 'ถัดไป' : busy ? 'กำลังบันทึก…' : 'บันทึกเป็นร่าง'}
          </button>
        </div>
      </form>
    </div>
  );
}
