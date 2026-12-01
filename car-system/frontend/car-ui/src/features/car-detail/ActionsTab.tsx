import { useState } from 'react';
import { carApi } from '../../api/endpoints';
import type { ActionStatus, CorrectiveAction, EffectivenessCheck, EvidenceInput, KpiComparator, Verdict } from '../../api/types';
import { useSession } from '../../app/session';
import { ActionButton } from '../../components/ActionButton';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { formatDate, formatDateTime } from '../../lib/date';
import { formatNumber } from '../../lib/format';
import { ACTION_LABEL, COMPARATOR_LABEL, VERDICT_LABEL } from '../../lib/labels';
import { currentRound, readOnlyReason, useCar } from './context';
import { EMPTY_EVIDENCE, EvidenceFields } from './EvidenceFields';
import { useApprovalCheck } from './useApprovalCheck';

/** ฟอร์มมาตรการ (ตัวเลขเก็บเป็นสตริง). */
interface ActionForm {
  id: string | null;
  causeId: string;
  title: string;
  description: string;
  ownerId: string;
  dueDate: string;
  standardize: boolean;
  metricName: string;
  definition: string;
  dataSource: string;
  baseline: string;
  target: string;
  comparator: KpiComparator;
  minSampleSize: string;
}

/** ฟอร์มผลวัดประสิทธิผล. */
interface CheckForm {
  action: CorrectiveAction;
  measuredValue: string;
  sampleSize: string;
  dataSource: string;
  sameDefinition: boolean;
  comment: string;
  evidence: EvidenceInput;
}

/**
 * ตัวเลขหรือ null.
 * @param v ข้อความ
 * @returns ตัวเลขหรือ null
 */
function num(v: string): number | null {
  // Step 1: ว่าง = null
  return v.trim() === '' ? null : Number(v);
}

/**
 * ข้อความเกณฑ์ KPI.
 * @param a มาตรการ
 * @returns ข้อความ
 */
function kpiText(a: CorrectiveAction): string {
  // Step 1: ไม่มี KPI
  const k = a.kpi;
  if (!k?.metricName) return 'ยังไม่กำหนด KPI';
  return `${k.metricName}: baseline ${formatNumber(k.baseline)} → เป้าหมาย ${k.comparator ? COMPARATOR_LABEL[k.comparator] : ''} ${formatNumber(k.target)}${k.minSampleSize ? ` (n ≥ ${String(k.minSampleSize)})` : ''}`;
}

/**
 * แท็บมาตรการและประสิทธิผล: วางแผนมาตรการพร้อม KPI, อัปเดตความคืบหน้า, บันทึกและทบทวนผลประสิทธิผล.
 * @returns JSX
 */
export function ActionsTab() {
  // Step 1: ข้อมูลพื้นฐาน
  const { detail, run, busy } = useCar();
  const { users, userName, yearFormat, actor } = useSession();
  const car = detail.car;
  const round = currentRound(detail);
  const ro = readOnlyReason(detail);
  const check = useApprovalCheck(car.id, car.version, actor?.id);
  const confirmedCauses = (round?.causes ?? []).filter((c) => c.status === 'CONFIRMED');
  const actions = round?.actions ?? [];
  const [form, setForm] = useState<ActionForm | null>(null);
  const [checkForm, setCheckForm] = useState<CheckForm | null>(null);
  const [review, setReview] = useState<{ check: EffectivenessCheck; verdict: Verdict } | null>(null);
  const [comment, setComment] = useState('');
  const [returnOpen, setReturnOpen] = useState(false);
  const [deleting, setDeleting] = useState<CorrectiveAction | null>(null);
  const planCheck = check('ACTION_PLAN');

  // Step 2: บันทึกมาตรการ
  const saveAction = async () => {
    if (!form) return;
    const ok = await run(
      (version) =>
        carApi.saveAction(car.id, form.id, {
          version,
          causeId: form.causeId,
          title: form.title,
          description: form.description,
          ownerId: form.ownerId,
          dueDate: form.dueDate || null,
          standardize: form.standardize,
          kpi: {
            metricName: form.metricName,
            definition: form.definition,
            dataSource: form.dataSource,
            baseline: num(form.baseline),
            target: num(form.target),
            comparator: form.comparator,
            minSampleSize: num(form.minSampleSize),
          },
        }),
      'บันทึกมาตรการแล้ว',
    );
    if (ok) setForm(null);
  };

  // Step 3: บันทึกผลวัด
  const saveCheck = async () => {
    if (!checkForm) return;
    const f = checkForm;
    const ok = await run(
      (version) =>
        carApi.recordEffectiveness(car.id, f.action.id, {
          version,
          measuredValue: Number(f.measuredValue),
          sampleSize: Number(f.sampleSize),
          dataSource: f.dataSource,
          sameDefinition: f.sameDefinition,
          comment: f.comment,
          evidence: f.evidence.title.trim() ? [f.evidence] : [],
        }),
      'บันทึกผลวัดประสิทธิผลแล้ว',
    );
    if (ok) setCheckForm(null);
  };

  /**
   * ปุ่มเปลี่ยนสถานะมาตรการถัดไป.
   * @param a มาตรการ
   * @returns สถานะถัดไปและป้าย หรือ null
   */
  const nextProgress = (a: CorrectiveAction): { status: ActionStatus; label: string } | null => {
    if (a.status === 'PLANNED') return { status: 'IN_PROGRESS', label: 'เริ่มดำเนินการ' };
    if (a.status === 'IN_PROGRESS') return { status: 'DONE', label: 'ทำเสร็จแล้ว' };
    return null;
  };

  // Step 4: render
  return (
    <div className="stack">
      {detail.alerts.length > 0 && (
        <ul className="banner banner-warning inline-list" aria-label="การแจ้งเตือนมาตรการ">
          {detail.alerts.map((al) => (
            <li key={al.actionId}>⏰ {al.message}</li>
          ))}
        </ul>
      )}
      <section className="card">
        <div className="section-head">
          <h2>มาตรการแก้ไข (Corrective Actions) — รอบที่ {car.currentRound}</h2>
          <div className="button-row">
            <ActionButton
              blockers={confirmedCauses.length === 0 ? ['ยังไม่มีสาเหตุที่ยืนยันแล้ว ต้องผูกมาตรการกับสาเหตุที่ยืนยัน'] : ro}
              showReasons={false}
              onClick={() => {
                setForm({
                  id: null,
                  causeId: confirmedCauses[0]?.id ?? '',
                  title: '',
                  description: '',
                  ownerId: '',
                  dueDate: '',
                  standardize: false,
                  metricName: '',
                  definition: '',
                  dataSource: '',
                  baseline: '',
                  target: '',
                  comparator: 'LTE',
                  minSampleSize: '',
                });
              }}
            >
              + เพิ่มมาตรการ
            </ActionButton>
            {planCheck && (
              <ActionButton tone="danger" busy={busy} onClick={() => { setReturnOpen(true); setComment(''); }}>
                ส่งแผนมาตรการกลับแก้ไข
              </ActionButton>
            )}
          </div>
        </div>
        {confirmedCauses.length === 0 && <p className="muted">ต้องมีสาเหตุที่ยืนยันแล้วก่อนวางแผนมาตรการ</p>}
        {actions.length === 0 && <p className="muted">ยังไม่มีมาตรการในรอบนี้</p>}
        {actions.map((a) => {
          const np = nextProgress(a);
          const latest = a.checks.at(-1);
          const reviewCheck = latest ? check('EFFECTIVENESS', latest.id) : null;
          return (
            <article key={a.id} className="subcard" data-testid="action-item">
              <header className="section-head">
                <h3>
                  {a.title} <span className="tag">{ACTION_LABEL[a.status]}</span>
                  {a.standardize && <span className="tag tag-success">ทำเป็นมาตรฐาน</span>}
                </h3>
              </header>
              <p className="muted">
                สาเหตุ: {round?.causes.find((c) => c.id === a.causeId)?.description ?? '-'} · ผู้รับผิดชอบ {userName(a.ownerId)} · กำหนดเสร็จ{' '}
                {formatDate(a.dueDate, yearFormat)}
                {a.approvedBy && ` · อนุมัติโดย ${userName(a.approvedBy)}`}
              </p>
              {a.description && <p>{a.description}</p>}
              <p>
                <strong>KPI:</strong> {kpiText(a)}
              </p>
              {a.checks.length > 0 && (
                <div className="table-wrap">
                  <table className="table table-compact">
                    <caption>ผลวัดประสิทธิผล</caption>
                    <thead>
                      <tr>
                        <th scope="col">วันที่</th>
                        <th scope="col">ค่าที่วัดได้</th>
                        <th scope="col">n</th>
                        <th scope="col">ถึงเกณฑ์</th>
                        <th scope="col">ผลทบทวน</th>
                        <th scope="col">คำเตือน</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.checks.map((ch) => (
                        <tr key={ch.id}>
                          <td>{formatDateTime(ch.recordedAt, yearFormat)}</td>
                          <td>{formatNumber(ch.measuredValue)}</td>
                          <td>{ch.sampleSize}</td>
                          <td>{ch.meetsCriteria ? '✔ ถึงเกณฑ์' : '✘ ไม่ถึงเกณฑ์'}</td>
                          <td>
                            {VERDICT_LABEL[ch.verdict]}
                            {ch.reviewedBy && ` (${userName(ch.reviewedBy)})`}
                            {ch.reviewComment && <div className="muted">{ch.reviewComment}</div>}
                          </td>
                          <td>{ch.warnings.join(' / ') || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="button-row">
                <ActionButton
                  tone="secondary"
                  blockers={ro}
                  showReasons={false}
                  onClick={() => {
                    const k = a.kpi;
                    const s = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
                    setForm({
                      id: a.id,
                      causeId: a.causeId ?? '',
                      title: a.title,
                      description: a.description ?? '',
                      ownerId: a.ownerId ?? '',
                      dueDate: a.dueDate ?? '',
                      standardize: a.standardize,
                      metricName: k?.metricName ?? '',
                      definition: k?.definition ?? '',
                      dataSource: k?.dataSource ?? '',
                      baseline: s(k?.baseline),
                      target: s(k?.target),
                      comparator: k?.comparator ?? 'LTE',
                      minSampleSize: s(k?.minSampleSize),
                    });
                  }}
                >
                  แก้ไข
                </ActionButton>
                <ActionButton tone="danger" blockers={ro} showReasons={false} onClick={() => { setDeleting(a); }}>
                  ลบ
                </ActionButton>
                {np && (
                  <ActionButton
                    blockers={ro}
                    busy={busy}
                    onClick={() => {
                      void run((version) => carApi.progress(car.id, a.id, version, np.status), `อัปเดตเป็น "${ACTION_LABEL[np.status]}" แล้ว`);
                    }}
                  >
                    {np.label}
                  </ActionButton>
                )}
                {(a.status === 'DONE' || a.status === 'VERIFIED_FAIL') && car.status === 'EFFECTIVENESS_CHECK' && (
                  <ActionButton
                    blockers={ro}
                    busy={busy}
                    onClick={() => {
                      setCheckForm({
                        action: a,
                        measuredValue: '',
                        sampleSize: '',
                        dataSource: a.kpi?.dataSource ?? '',
                        sameDefinition: false,
                        comment: '',
                        evidence: EMPTY_EVIDENCE,
                      });
                    }}
                  >
                    บันทึกผลวัดประสิทธิผล
                  </ActionButton>
                )}
                {latest && latest.verdict === 'PENDING' && (
                  <>
                    <ActionButton
                      blockers={reviewCheck ? (reviewCheck.allowed ? [] : reviewCheck.blockers) : ['ไม่มีรายการรอทบทวนนี้']}
                      busy={busy}
                      onClick={() => { setReview({ check: latest, verdict: 'PASS' }); setComment(''); }}
                    >
                      ทบทวน: ผ่าน
                    </ActionButton>
                    <ActionButton
                      tone="danger"
                      blockers={reviewCheck ? (reviewCheck.allowed ? [] : reviewCheck.blockers) : ['ไม่มีรายการรอทบทวนนี้']}
                      busy={busy}
                      showReasons={false}
                      onClick={() => { setReview({ check: latest, verdict: 'FAIL' }); setComment(''); }}
                    >
                      ทบทวน: ไม่ผ่าน
                    </ActionButton>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <ConfirmDialog
        open={form !== null}
        title={form?.id ? 'แก้ไขมาตรการ' : 'เพิ่มมาตรการ'}
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!form || form.title.trim() === '' || form.causeId === ''}
        onCancel={() => { setForm(null); }}
        onConfirm={() => { void saveAction(); }}
      >
        {form && (
          <div className="form-grid">
            <FormField label="สาเหตุที่ยืนยันแล้ว" required>
              <select value={form.causeId} onChange={(e) => { setForm({ ...form, causeId: e.target.value }); }}>
                {confirmedCauses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.description}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="ชื่อมาตรการ" required>
              <input value={form.title} maxLength={200} onChange={(e) => { setForm({ ...form, title: e.target.value }); }} />
            </FormField>
            <FormField label="รายละเอียด">
              <textarea rows={2} value={form.description} onChange={(e) => { setForm({ ...form, description: e.target.value }); }} />
            </FormField>
            <FormField label="ผู้รับผิดชอบ" required>
              <select value={form.ownerId} onChange={(e) => { setForm({ ...form, ownerId: e.target.value }); }}>
                <option value="">— เลือก —</option>
                {users.filter((u) => u.active).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="กำหนดเสร็จ" required>
              <input type="date" value={form.dueDate} onChange={(e) => { setForm({ ...form, dueDate: e.target.value }); }} />
            </FormField>
            <label className="check">
              <input type="checkbox" checked={form.standardize} onChange={(e) => { setForm({ ...form, standardize: e.target.checked }); }} />
              ทำเป็นมาตรฐาน (standardize) หลังผ่าน
            </label>
            <FormField label="KPI: ชื่อตัวชี้วัด" required>
              <input value={form.metricName} onChange={(e) => { setForm({ ...form, metricName: e.target.value }); }} />
            </FormField>
            <FormField label="KPI: นิยาม" required hint="ต้องมีนิยาม เป้าหมาย และเงื่อนไขก่อนอนุมัติมาตรการ">
              <input value={form.definition} onChange={(e) => { setForm({ ...form, definition: e.target.value }); }} />
            </FormField>
            <FormField label="KPI: แหล่งข้อมูล">
              <input value={form.dataSource} onChange={(e) => { setForm({ ...form, dataSource: e.target.value }); }} />
            </FormField>
            <FormField label="Baseline">
              <input type="number" step="any" value={form.baseline} onChange={(e) => { setForm({ ...form, baseline: e.target.value }); }} />
            </FormField>
            <FormField label="เงื่อนไข">
              <select value={form.comparator} onChange={(e) => { setForm({ ...form, comparator: e.target.value as KpiComparator }); }}>
                {(Object.keys(COMPARATOR_LABEL) as KpiComparator[]).map((k) => (
                  <option key={k} value={k}>
                    {COMPARATOR_LABEL[k]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="เป้าหมาย" required>
              <input type="number" step="any" value={form.target} onChange={(e) => { setForm({ ...form, target: e.target.value }); }} />
            </FormField>
            <FormField label="ขนาดตัวอย่างขั้นต่ำ">
              <input type="number" min={1} value={form.minSampleSize} onChange={(e) => { setForm({ ...form, minSampleSize: e.target.value }); }} />
            </FormField>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={checkForm !== null}
        title={`บันทึกผลวัดประสิทธิผล: ${checkForm?.action.title ?? ''}`}
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!checkForm || checkForm.measuredValue.trim() === '' || checkForm.sampleSize.trim() === '' || checkForm.dataSource.trim() === ''}
        onCancel={() => { setCheckForm(null); }}
        onConfirm={() => { void saveCheck(); }}
      >
        {checkForm && (
          <div className="stack">
            <p className="muted">{kpiText(checkForm.action)}</p>
            <div className="form-grid">
              <FormField label="ค่าที่วัดได้" required>
                <input type="number" step="any" value={checkForm.measuredValue} onChange={(e) => { setCheckForm({ ...checkForm, measuredValue: e.target.value }); }} />
              </FormField>
              <FormField label="ขนาดตัวอย่าง (n)" required>
                <input type="number" min={1} value={checkForm.sampleSize} onChange={(e) => { setCheckForm({ ...checkForm, sampleSize: e.target.value }); }} />
              </FormField>
              <FormField label="แหล่งข้อมูล" required>
                <input value={checkForm.dataSource} onChange={(e) => { setCheckForm({ ...checkForm, dataSource: e.target.value }); }} />
              </FormField>
              <label className="check">
                <input type="checkbox" checked={checkForm.sameDefinition} onChange={(e) => { setCheckForm({ ...checkForm, sameDefinition: e.target.checked }); }} />
                ใช้นิยามเดียวกับ baseline
              </label>
            </div>
            <FormField label="ความเห็น">
              <textarea rows={2} value={checkForm.comment} onChange={(e) => { setCheckForm({ ...checkForm, comment: e.target.value }); }} />
            </FormField>
            <EvidenceFields value={checkForm.evidence} onChange={(ev) => { setCheckForm({ ...checkForm, evidence: ev }); }} />
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={review !== null}
        title={review?.verdict === 'PASS' ? 'ยืนยันผลประสิทธิผล: ผ่าน' : 'ยืนยันผลประสิทธิผล: ไม่ผ่าน'}
        tone={review?.verdict === 'PASS' ? 'primary' : 'danger'}
        busy={busy}
        confirmDisabled={review?.verdict === 'FAIL' && comment.trim() === ''}
        onCancel={() => { setReview(null); }}
        onConfirm={() => {
          if (!review) return;
          const r = review;
          void run(
            (version) => carApi.reviewEffectiveness(car.id, r.check.id, version, r.verdict, comment),
            r.verdict === 'PASS' ? 'บันทึกผล: ผ่าน' : 'บันทึกผล: ไม่ผ่าน',
          ).then((ok) => {
            if (ok) setReview(null);
          });
        }}
      >
        {review?.verdict === 'FAIL' && (
          <p className="consequence">ผลไม่ผ่านทำให้ปิด CAR ไม่ได้ ขั้นต่อไปต้องย้อนกลับไปวิเคราะห์ใหม่ (เปิดรอบใหม่ เก็บรอบเดิมเป็นประวัติ) หรือวางแผนมาตรการใหม่</p>
        )}
        <FormField label="ความเห็น" required={review?.verdict === 'FAIL'}>
          <textarea rows={3} value={comment} onChange={(e) => { setComment(e.target.value); }} />
        </FormField>
      </ConfirmDialog>

      <ConfirmDialog
        open={returnOpen}
        title="ส่งแผนมาตรการกลับแก้ไข"
        tone="danger"
        busy={busy}
        confirmDisabled={comment.trim() === ''}
        onCancel={() => { setReturnOpen(false); }}
        onConfirm={() => {
          void run((version) => carApi.returnActionPlan(car.id, version, comment), 'ส่งแผนมาตรการกลับแล้ว').then((ok) => {
            if (ok) setReturnOpen(false);
          });
        }}
      >
        <FormField label="ความเห็น" required>
          <textarea rows={3} value={comment} onChange={(e) => { setComment(e.target.value); }} />
        </FormField>
      </ConfirmDialog>

      <ConfirmDialog
        open={deleting !== null}
        title={`ลบมาตรการ "${deleting?.title ?? ''}"`}
        tone="danger"
        confirmText="ลบ"
        busy={busy}
        onCancel={() => { setDeleting(null); }}
        onConfirm={() => {
          if (!deleting) return;
          const d = deleting;
          void run((version) => carApi.deleteAction(car.id, version, d.id), 'ลบมาตรการแล้ว').then((ok) => {
            if (ok) setDeleting(null);
          });
        }}
      >
        <p>การลบนี้จะถูกบันทึกใน audit log</p>
      </ConfirmDialog>
    </div>
  );
}
