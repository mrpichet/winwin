import { useState } from 'react';
import { carApi } from '../../api/endpoints';
import type { EvidenceInput, TransitionOption } from '../../api/types';
import { ActionButton } from '../../components/ActionButton';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { addDays, todayIso } from '../../lib/date';
import { useCar } from './context';
import { EMPTY_EVIDENCE, EvidenceFields } from './EvidenceFields';

/**
 * แผงเปลี่ยนสถานะ: ปุ่มแต่ละตัวมาจาก GET transitions ของ backend — ปุ่มที่ทำไม่ได้แสดง blockers ภาษาไทย.
 * @returns JSX
 */
export function TransitionPanel() {
  // Step 1: state ของ dialog
  const { detail, run, busy } = useCar();
  const [open, setOpen] = useState<TransitionOption | null>(null);
  const [reason, setReason] = useState('');
  const [reviewDate, setReviewDate] = useState(addDays(todayIso(), 14));
  const [evidence, setEvidence] = useState<EvidenceInput>(EMPTY_EVIDENCE);
  const options = detail.transitions;
  if (options.length === 0) {
    return <p className="muted">ไม่มีการเปลี่ยนสถานะที่เป็นไปได้จากสถานะนี้</p>;
  }
  // Step 2: ยืนยันการเปลี่ยนสถานะ
  const confirm = async () => {
    if (!open) return;
    const ok = await run(
      (version) =>
        carApi.transition(detail.car.id, {
          version,
          target: open.target,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(open.requiresReviewDate ? { expectedReviewDate: reviewDate } : {}),
          ...(open.requiresEvidence && evidence.title ? { evidence: [evidence] } : {}),
        }),
      `เปลี่ยนสถานะเป็น "${open.label}" เรียบร้อย`,
    );
    if (ok) {
      setOpen(null);
      setReason('');
      setEvidence(EMPTY_EVIDENCE);
    }
  };
  // Step 3: render ปุ่ม + dialog
  return (
    <section className="card transition-panel" aria-label="เปลี่ยนสถานะ">
      <h2>ขั้นตอนถัดไป</h2>
      <div className="transition-buttons">
        {options.map((o) => (
          <div key={o.target + o.kind} className="transition-option" data-testid={`transition-${o.target}`}>
            <ActionButton
              tone={o.kind === 'REJECT' ? 'danger' : o.kind === 'FORWARD' ? 'primary' : 'secondary'}
              blockers={o.blockers}
              busy={busy}
              onClick={() => {
                setOpen(o);
              }}
            >
              {o.label}
            </ActionButton>
            {o.warnings.length > 0 && <p className="warning-text">⚠ {o.warnings.join(' / ')}</p>}
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={open !== null}
        title={open ? `ยืนยัน: ${open.label}` : ''}
        tone={open?.kind === 'REJECT' ? 'danger' : 'primary'}
        busy={busy}
        confirmDisabled={(open?.requiresReason ?? false) && reason.trim() === ''}
        onCancel={() => {
          setOpen(null);
        }}
        onConfirm={() => {
          void confirm();
        }}
      >
        {open?.consequence && <p className="consequence">{open.consequence}</p>}
        {open?.requiresReason && (
          <FormField label="เหตุผล" required>
            <textarea rows={3} value={reason} maxLength={4000} onChange={(e) => { setReason(e.target.value); }} />
          </FormField>
        )}
        {open?.requiresReviewDate && (
          <FormField label="วันที่คาดว่าจะกลับมาทบทวน" required>
            <input type="date" value={reviewDate} min={todayIso()} onChange={(e) => { setReviewDate(e.target.value); }} />
          </FormField>
        )}
        {open?.requiresEvidence && <EvidenceFields value={evidence} onChange={setEvidence} />}
      </ConfirmDialog>
    </section>
  );
}
