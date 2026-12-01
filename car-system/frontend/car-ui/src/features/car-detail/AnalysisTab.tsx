import { useState } from 'react';
import { carApi } from '../../api/endpoints';
import type { AnalysisKind, AnalysisView, Cause, EvidenceInput, StatTestKind } from '../../api/types';
import { useSession } from '../../app/session';
import { ActionButton } from '../../components/ActionButton';
import { ChecklistPanel } from '../../components/ChecklistPanel';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { SafeLink } from '../../components/SafeLink';
import { formatDateTime } from '../../lib/date';
import { CAUSE_LABEL, KIND_LABEL } from '../../lib/labels';
import { AnalysisResult } from './AnalysisResult';
import {
  EMPTY_ANALYSIS_FORM,
  LINE_FORMAT,
  fromAnalysisData,
  toAnalysisData,
  type AnalysisForm,
} from './analysisForm';
import { currentRound, readOnlyReason, useCar } from './context';
import { EMPTY_EVIDENCE, EvidenceFields } from './EvidenceFields';
import { useApprovalCheck } from './useApprovalCheck';

/** state ของ dialog ผลวิเคราะห์. */
interface AnalysisDraft {
  id: string | null;
  methodId: string;
  title: string;
  causeIds: string[];
  form: AnalysisForm;
}

/** state ของ dialog สาเหตุ. */
interface CauseDraft {
  id: string | null;
  description: string;
  category: string;
  methodIds: string[];
  analysisIds: string[];
  confidence: string;
  confidenceRationale: string;
}

const STAT_KIND_LABEL: Record<StatTestKind, string> = {
  DESCRIPTIVE: 'สถิติเชิงพรรณนา',
  TWO_SAMPLE_T: 'Two-sample t-test (Welch)',
  PAIRED_T: 'Paired t-test',
  CORRELATION: 'Correlation (Pearson)',
};

/**
 * แท็บวิเคราะห์สาเหตุ: ผลวิเคราะห์ (Pareto/FMEA/สถิติ/ฯลฯ) และสาเหตุพร้อม checklist หลักฐานจาก backend.
 * @returns JSX
 */
export function AnalysisTab() {
  // Step 1: ข้อมูลพื้นฐาน
  const { detail, run, busy, settings } = useCar();
  const { userName, yearFormat, actor } = useSession();
  const car = detail.car;
  const round = currentRound(detail);
  const ro = readOnlyReason(detail);
  const methods = (settings?.analysisMethods ?? []).filter((m) => m.active);
  const views: AnalysisView[] = detail.analyses[String(car.currentRound)] ?? [];
  const causes = round?.causes ?? [];
  const check = useApprovalCheck(car.id, car.version, actor?.id);
  const [draft, setDraft] = useState<AnalysisDraft | null>(null);
  const [cause, setCause] = useState<CauseDraft | null>(null);
  const [evidenceFor, setEvidenceFor] = useState<Cause | null>(null);
  const [evidence, setEvidence] = useState<EvidenceInput>(EMPTY_EVIDENCE);
  const [review, setReview] = useState<{ cause: Cause; mode: 'confirm' | 'return' } | null>(null);
  const [comment, setComment] = useState('');
  const [exclude, setExclude] = useState(false);
  const [deleting, setDeleting] = useState<AnalysisView | null>(null);
  const [roundOpen, setRoundOpen] = useState(false);
  const [roundReason, setRoundReason] = useState('');
  const [reselect, setReselect] = useState(false);

  const method = methods.find((m) => m.id === draft?.methodId);
  const kind: AnalysisKind = method?.kind ?? 'EXTERNAL';

  /**
   * อัปเดตฟอร์มข้อมูลวิเคราะห์.
   * @param patch ค่าที่เปลี่ยน
   */
  const setForm = (patch: Partial<AnalysisForm>) => {
    setDraft((d) => (d ? { ...d, form: { ...d.form, ...patch } } : d));
  };

  // Step 2: บันทึกผลวิเคราะห์
  const saveAnalysis = async () => {
    if (!draft) return;
    const ok = await run(
      (version) =>
        carApi.saveAnalysis(car.id, draft.id, {
          version,
          kind,
          methodId: draft.methodId,
          title: draft.title,
          causeIds: draft.causeIds,
          data: toAnalysisData(kind, draft.form, round?.problemCandidates ?? []),
        }),
      'บันทึกผลวิเคราะห์แล้ว',
    );
    if (ok) setDraft(null);
  };

  // Step 3: บันทึกสาเหตุ
  const saveCause = async () => {
    if (!cause) return;
    const ok = await run(
      (version) =>
        carApi.saveCause(car.id, cause.id, {
          version,
          description: cause.description,
          category: cause.category,
          methodIds: cause.methodIds,
          analysisIds: cause.analysisIds,
          confidence: cause.confidence.trim() === '' ? null : Number(cause.confidence),
          confidenceRationale: cause.confidenceRationale,
        }),
      'บันทึกสาเหตุแล้ว',
    );
    if (ok) setCause(null);
  };

  /**
   * blockers ของปุ่มยืนยัน/ส่งกลับสาเหตุ (จากรายการรออนุมัติของ backend).
   * @param c สาเหตุ
   * @returns ข้อความ
   */
  const reviewBlockers = (c: Cause): string[] => {
    const r = check('CAUSE_CONFIRMATION', c.id);
    if (!r) return ['ไม่มีรายการรอยืนยันสาเหตุนี้สำหรับผู้ใช้ปัจจุบัน (ต้องขอยืนยันก่อน และต้องเป็นผู้ทบทวน)'];
    return r.allowed ? [] : r.blockers;
  };

  /**
   * สลับค่าในรายการ.
   * @param xs รายการเดิม
   * @param x ค่า
   * @returns รายการใหม่
   */
  const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((v) => v !== x) : [...xs, x]);

  // Step 4: render
  return (
    <div className="stack">
      <section className="card">
        <div className="section-head">
          <h2>ผลการวิเคราะห์ — รอบที่ {car.currentRound}</h2>
          <ActionButton
            blockers={ro}
            showReasons={false}
            onClick={() => {
              setDraft({ id: null, methodId: methods[0]?.id ?? '', title: '', causeIds: [], form: { ...EMPTY_ANALYSIS_FORM } });
            }}
          >
            + เพิ่มผลวิเคราะห์
          </ActionButton>
        </div>
        {views.length === 0 && <p className="muted">ยังไม่มีผลวิเคราะห์ในรอบนี้</p>}
        {views.map((v) => (
          <article key={v.artifact.id} className="subcard" data-testid="analysis-item">
            <header className="section-head">
              <h3>
                {v.artifact.title} <span className="tag">{KIND_LABEL[v.artifact.kind]}</span>
              </h3>
              <div className="button-row">
                <ActionButton
                  tone="secondary"
                  blockers={ro}
                  showReasons={false}
                  onClick={() => {
                    setDraft({
                      id: v.artifact.id,
                      methodId: v.artifact.methodId ?? '',
                      title: v.artifact.title,
                      causeIds: v.artifact.causeIds,
                      form: fromAnalysisData(v.artifact.data),
                    });
                  }}
                >
                  แก้ไข
                </ActionButton>
                <ActionButton tone="danger" blockers={ro} showReasons={false} onClick={() => { setDeleting(v); }}>
                  ลบ
                </ActionButton>
              </div>
            </header>
            <p className="muted">
              โดย {userName(v.artifact.createdBy)} · {formatDateTime(v.artifact.createdAt, yearFormat)}
            </p>
            <AnalysisResult view={v} />
            {v.warnings.length > 0 && (
              <ul className="warning-list">
                {v.warnings.map((w) => (
                  <li key={w}>⚠ {w}</li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </section>

      <section className="card">
        <div className="section-head">
          <h2>สาเหตุ (Causes)</h2>
          <ActionButton
            blockers={ro}
            showReasons={false}
            onClick={() => {
              setCause({ id: null, description: '', category: '', methodIds: [], analysisIds: [], confidence: '', confidenceRationale: '' });
            }}
          >
            + เพิ่มสาเหตุ
          </ActionButton>
        </div>
        {causes.length === 0 && <p className="muted">ยังไม่มีสาเหตุ</p>}
        {causes.map((c) => {
          const rc = detail.causeChecks[c.id];
          return (
            <article key={c.id} className="subcard" data-testid="cause-item">
              <header className="section-head">
                <h3>
                  {c.description} <span className={`tag tag-${c.status === 'CONFIRMED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'}`}>{CAUSE_LABEL[c.status]}</span>
                </h3>
              </header>
              <p className="muted">
                หมวด: {c.category ?? '-'} · วิธี: {c.methodIds.map((id) => methods.find((m) => m.id === id)?.name ?? id).join(', ') || '-'} ·
                ความมั่นใจ: {c.confidence ?? '-'}
                {c.confirmedBy && ` · ยืนยันโดย ${userName(c.confirmedBy)} ${formatDateTime(c.confirmedAt, yearFormat)}`}
              </p>
              {c.reviewComment && <p>ความเห็นผู้ทบทวน: {c.reviewComment}</p>}
              {c.evidence.length > 0 && (
                <ul className="evidence-list">
                  {c.evidence.map((ev) => (
                    <li key={ev.id}>
                      {ev.url ? <SafeLink href={ev.url}>{ev.title}</SafeLink> : ev.title}
                      {ev.methodId && <span className="muted"> ({methods.find((m) => m.id === ev.methodId)?.name ?? ev.methodId})</span>}
                    </li>
                  ))}
                </ul>
              )}
              {rc && (
                <ChecklistPanel
                  title="ตรวจหลักฐานก่อนยืนยัน"
                  items={rc.blockers.map((b, i) => ({ id: `${c.id}-${String(i)}`, label: b, ok: false }))}
                  emptyText={rc.allowed ? 'ผ่านเงื่อนไขหลักฐานแล้ว' : ''}
                  warnings={[...rc.warnings, ...c.approvalWarnings]}
                />
              )}
              <div className="button-row">
                <ActionButton
                  tone="secondary"
                  blockers={ro}
                  showReasons={false}
                  onClick={() => {
                    setCause({
                      id: c.id,
                      description: c.description,
                      category: c.category ?? '',
                      methodIds: c.methodIds,
                      analysisIds: c.analysisIds,
                      confidence: c.confidence === null ? '' : String(c.confidence),
                      confidenceRationale: c.confidenceRationale ?? '',
                    });
                  }}
                >
                  แก้ไข
                </ActionButton>
                <ActionButton tone="secondary" blockers={ro} showReasons={false} onClick={() => { setEvidenceFor(c); setEvidence(EMPTY_EVIDENCE); }}>
                  แนบหลักฐาน
                </ActionButton>
                {c.status === 'HYPOTHESIS' && (
                  <ActionButton
                    blockers={rc && !rc.allowed ? rc.blockers : ro}
                    busy={busy}
                    onClick={() => {
                      void run((version) => carApi.requestCauseConfirmation(car.id, c.id, version), 'ส่งขอยืนยันสาเหตุแล้ว');
                    }}
                  >
                    ขอยืนยันสาเหตุ
                  </ActionButton>
                )}
                {c.status === 'PENDING_CONFIRMATION' && (
                  <>
                    <ActionButton blockers={reviewBlockers(c)} busy={busy} onClick={() => { setReview({ cause: c, mode: 'confirm' }); setComment(''); }}>
                      ยืนยันสาเหตุ
                    </ActionButton>
                    <ActionButton
                      tone="danger"
                      blockers={check('CAUSE_CONFIRMATION', c.id) ? [] : reviewBlockers(c)}
                      busy={busy}
                      showReasons={false}
                      onClick={() => { setReview({ cause: c, mode: 'return' }); setComment(''); setExclude(false); }}
                    >
                      ส่งกลับ / ตัดออก
                    </ActionButton>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section className="card">
        <h2>เปิดรอบวิเคราะห์ใหม่</h2>
        <p className="muted">
          ใช้เมื่อผลไม่เป็นไปตามคาด ระบบจะเก็บรอบเดิมไว้เป็นประวัติ (เมื่อผลประสิทธิผลไม่ผ่าน ใช้ปุ่ม "ย้อนกลับไปวิเคราะห์ใหม่" ในแผงขั้นตอนถัดไป)
        </p>
        <ActionButton tone="secondary" blockers={ro} busy={busy} onClick={() => { setRoundOpen(true); setRoundReason(''); }}>
          เปิดรอบใหม่
        </ActionButton>
      </section>

      <ConfirmDialog
        open={draft !== null}
        title={draft?.id ? 'แก้ไขผลวิเคราะห์' : 'เพิ่มผลวิเคราะห์'}
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!draft || draft.title.trim() === '' || draft.methodId === ''}
        onCancel={() => { setDraft(null); }}
        onConfirm={() => { void saveAnalysis(); }}
      >
        {draft && (
          <div className="stack">
            <FormField label="วิธีวิเคราะห์" required hint={method ? `${method.suitableFor ?? ''}${method.brainstorming ? ' (วิธีระดมความคิด — ใช้หาสมมติฐานเท่านั้น)' : ''}` : undefined}>
              <select value={draft.methodId} onChange={(e) => { setDraft({ ...draft, methodId: e.target.value }); }}>
                {methods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="ชื่อผลวิเคราะห์" required>
              <input value={draft.title} maxLength={200} onChange={(e) => { setDraft({ ...draft, title: e.target.value }); }} />
            </FormField>
            {causes.length > 0 && (
              <fieldset>
                <legend>เกี่ยวข้องกับสาเหตุ</legend>
                {causes.map((c) => (
                  <label key={c.id} className="check">
                    <input type="checkbox" checked={draft.causeIds.includes(c.id)} onChange={() => { setDraft({ ...draft, causeIds: toggle(draft.causeIds, c.id) }); }} />
                    {c.description}
                  </label>
                ))}
              </fieldset>
            )}
            {kind === 'PARETO' && <p className="muted">ใช้ปัญหาที่เสนอในรอบนี้ ({round?.problemCandidates.length ?? 0} รายการ) คำนวณ Pareto</p>}
            {(kind === 'FISHBONE' || kind === 'FIVE_WHYS') && (
              <FormField label="ปัญหา" required>
                <input value={draft.form.problem} onChange={(e) => { setForm({ problem: e.target.value }); }} />
              </FormField>
            )}
            {LINE_FORMAT[kind] && (
              <FormField label="ข้อมูล" hint={LINE_FORMAT[kind]}>
                <textarea rows={6} value={draft.form.lines} onChange={(e) => { setForm({ lines: e.target.value }); }} />
              </FormField>
            )}
            {kind === 'FIVE_WHYS' && (
              <FormField label="สาเหตุราก (สมมติฐาน)">
                <input value={draft.form.rootCause} onChange={(e) => { setForm({ rootCause: e.target.value }); }} />
              </FormField>
            )}
            {kind === 'STATISTICS' && (
              <div className="form-grid">
                <FormField label="ชนิดการทดสอบ">
                  <select value={draft.form.statKind} onChange={(e) => { setForm({ statKind: e.target.value as StatTestKind }); }}>
                    {(Object.keys(STAT_KIND_LABEL) as StatTestKind[]).map((k) => (
                      <option key={k} value={k}>
                        {STAT_KIND_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="ระดับความเชื่อมั่น (0–1)">
                  <input type="number" step="0.01" min="0.5" max="0.999" value={draft.form.confidenceLevel} onChange={(e) => { setForm({ confidenceLevel: e.target.value }); }} />
                </FormField>
                <FormField label="นิยามตัวชี้วัด" required>
                  <input value={draft.form.metricDefinition} onChange={(e) => { setForm({ metricDefinition: e.target.value }); }} />
                </FormField>
                <FormField label="แหล่งข้อมูล" required>
                  <input value={draft.form.dataSource} onChange={(e) => { setForm({ dataSource: e.target.value }); }} />
                </FormField>
                <FormField label="ชื่อชุดข้อมูลแรก">
                  <input value={draft.form.beforeLabel} onChange={(e) => { setForm({ beforeLabel: e.target.value }); }} />
                </FormField>
                <FormField label="ค่าชุดแรก" hint="คั่นด้วยจุลภาคหรือเว้นวรรค">
                  <textarea rows={2} value={draft.form.before} onChange={(e) => { setForm({ before: e.target.value }); }} />
                </FormField>
                {draft.form.statKind !== 'DESCRIPTIVE' && (
                  <>
                    <FormField label="ชื่อชุดข้อมูลที่สอง">
                      <input value={draft.form.afterLabel} onChange={(e) => { setForm({ afterLabel: e.target.value }); }} />
                    </FormField>
                    <FormField label="ค่าชุดที่สอง">
                      <textarea rows={2} value={draft.form.after} onChange={(e) => { setForm({ after: e.target.value }); }} />
                    </FormField>
                  </>
                )}
                <label className="check">
                  <input type="checkbox" checked={draft.form.sameDefinitionConfirmed} onChange={(e) => { setForm({ sameDefinitionConfirmed: e.target.checked }); }} />
                  ยืนยันว่าทั้งสองชุดใช้นิยามและวิธีเก็บข้อมูลเดียวกัน
                </label>
              </div>
            )}
            {kind === 'EXTERNAL' && (
              <div className="form-grid">
                {(
                  [
                    ['methodName', 'ชื่อวิธี'],
                    ['tool', 'เครื่องมือ (เช่น Minitab, R)'],
                    ['sampleSize', 'ขนาดตัวอย่าง'],
                    ['period', 'ช่วงเวลาข้อมูล'],
                    ['hypothesis', 'สมมติฐาน'],
                    ['resultSummary', 'สรุปผล'],
                    ['pValue', 'p-value'],
                    ['ciLow', 'CI ล่าง'],
                    ['ciHigh', 'CI บน'],
                    ['evidenceUrl', 'ลิงก์หลักฐาน (http/https)'],
                  ] as const
                ).map(([k, l]) => (
                  <FormField key={k} label={l}>
                    <input value={draft.form[k]} onChange={(e) => { setForm({ [k]: e.target.value }); }} />
                  </FormField>
                ))}
                <label className="check">
                  <input type="checkbox" checked={draft.form.correlational} onChange={(e) => { setForm({ correlational: e.target.checked }); }} />
                  เป็นผลเชิงสหสัมพันธ์ (ไม่ใช่เหตุและผล)
                </label>
              </div>
            )}
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={cause !== null}
        title={cause?.id ? 'แก้ไขสาเหตุ' : 'เพิ่มสาเหตุ'}
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!cause || cause.description.trim() === ''}
        onCancel={() => { setCause(null); }}
        onConfirm={() => { void saveCause(); }}
      >
        {cause && (
          <div className="stack">
            <FormField label="คำอธิบายสาเหตุ" required>
              <textarea rows={2} value={cause.description} onChange={(e) => { setCause({ ...cause, description: e.target.value }); }} />
            </FormField>
            <FormField label="หมวด">
              <input value={cause.category} onChange={(e) => { setCause({ ...cause, category: e.target.value }); }} />
            </FormField>
            <fieldset>
              <legend>วิธีวิเคราะห์ที่ใช้</legend>
              {methods.map((m) => (
                <label key={m.id} className="check">
                  <input type="checkbox" checked={cause.methodIds.includes(m.id)} onChange={() => { setCause({ ...cause, methodIds: toggle(cause.methodIds, m.id) }); }} />
                  {m.name}
                  {m.brainstorming ? ' (ระดมความคิด)' : ''}
                </label>
              ))}
            </fieldset>
            {views.length > 0 && (
              <fieldset>
                <legend>ผลวิเคราะห์ที่สนับสนุน</legend>
                {views.map((v) => (
                  <label key={v.artifact.id} className="check">
                    <input
                      type="checkbox"
                      checked={cause.analysisIds.includes(v.artifact.id)}
                      onChange={() => { setCause({ ...cause, analysisIds: toggle(cause.analysisIds, v.artifact.id) }); }}
                    />
                    {v.artifact.title}
                  </label>
                ))}
              </fieldset>
            )}
            <FormField label="ระดับความมั่นใจ (1–5)">
              <input type="number" min={1} max={5} value={cause.confidence} onChange={(e) => { setCause({ ...cause, confidence: e.target.value }); }} />
            </FormField>
            <FormField label="เหตุผลของระดับความมั่นใจ">
              <textarea rows={2} value={cause.confidenceRationale} onChange={(e) => { setCause({ ...cause, confidenceRationale: e.target.value }); }} />
            </FormField>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={evidenceFor !== null}
        title={`แนบหลักฐานให้สาเหตุ: ${evidenceFor?.description ?? ''}`}
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={evidence.title.trim() === ''}
        onCancel={() => { setEvidenceFor(null); }}
        onConfirm={() => {
          if (!evidenceFor) return;
          void run((version) => carApi.addCauseEvidence(car.id, evidenceFor.id, version, evidence), 'แนบหลักฐานแล้ว').then((ok) => {
            if (ok) setEvidenceFor(null);
          });
        }}
      >
        <EvidenceFields value={evidence} onChange={setEvidence} methods={methods} />
      </ConfirmDialog>

      <ConfirmDialog
        open={review !== null}
        title={review?.mode === 'confirm' ? 'ยืนยันสาเหตุ' : 'ส่งสาเหตุกลับ / ตัดออก'}
        tone={review?.mode === 'confirm' ? 'primary' : 'danger'}
        busy={busy}
        confirmDisabled={review?.mode === 'return' && comment.trim() === ''}
        onCancel={() => { setReview(null); }}
        onConfirm={() => {
          if (!review) return;
          const r = review;
          void run(
            (version) =>
              r.mode === 'confirm'
                ? carApi.confirmCause(car.id, r.cause.id, version, comment)
                : carApi.returnCause(car.id, r.cause.id, version, comment, exclude),
            r.mode === 'confirm' ? 'ยืนยันสาเหตุแล้ว' : 'ส่งสาเหตุกลับแล้ว',
          ).then((ok) => {
            if (ok) setReview(null);
          });
        }}
      >
        <p>{review?.cause.description}</p>
        <FormField label="ความเห็น" required={review?.mode === 'return'}>
          <textarea rows={3} value={comment} onChange={(e) => { setComment(e.target.value); }} />
        </FormField>
        {review?.mode === 'return' && (
          <label className="check">
            <input type="checkbox" checked={exclude} onChange={(e) => { setExclude(e.target.checked); }} />
            ตัดสาเหตุนี้ออก (ไม่ใช่สาเหตุจริง)
          </label>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleting !== null}
        title={`ลบผลวิเคราะห์ "${deleting?.artifact.title ?? ''}"`}
        tone="danger"
        confirmText="ลบ"
        busy={busy}
        onCancel={() => { setDeleting(null); }}
        onConfirm={() => {
          if (!deleting) return;
          const d = deleting;
          void run((version) => carApi.deleteAnalysis(car.id, version, d.artifact.id), 'ลบผลวิเคราะห์แล้ว').then((ok) => {
            if (ok) setDeleting(null);
          });
        }}
      >
        <p>การลบนี้จะถูกบันทึกใน audit log</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={roundOpen}
        title="เปิดรอบวิเคราะห์ใหม่"
        busy={busy}
        confirmDisabled={roundReason.trim() === ''}
        onCancel={() => { setRoundOpen(false); }}
        onConfirm={() => {
          void run((version) => carApi.newRound(car.id, version, roundReason, reselect), 'เปิดรอบวิเคราะห์ใหม่แล้ว').then((ok) => {
            if (ok) setRoundOpen(false);
          });
        }}
      >
        <FormField label="เหตุผล" required>
          <textarea rows={3} value={roundReason} onChange={(e) => { setRoundReason(e.target.value); }} />
        </FormField>
        <label className="check">
          <input type="checkbox" checked={reselect} onChange={(e) => { setReselect(e.target.checked); }} />
          คัดเลือกปัญหาใหม่ในรอบนี้
        </label>
      </ConfirmDialog>
    </div>
  );
}
