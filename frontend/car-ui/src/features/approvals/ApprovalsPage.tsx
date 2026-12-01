import { useState } from 'react';
import { Link } from 'react-router';
import { decide, getApprovals } from '../../api/endpoints';
import { errorMessage } from '../../api/errors';
import type { ApprovalItem, Decision, EvidenceInput } from '../../api/types';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { ActionButton } from '../../components/ActionButton';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime, todayIso } from '../../lib/date';
import { useAsync, useErrorText } from '../../lib/hooks';
import { APPROVAL_LABEL } from '../../lib/labels';
import { EMPTY_EVIDENCE, EvidenceFields } from '../car-detail/EvidenceFields';

/** ตัวเลือกการตัดสินใจของแต่ละชนิดรายการ. */
interface DecisionOption {
  decision: Decision;
  label: string;
  tone: 'primary' | 'danger';
  needsComment: boolean;
}

/**
 * ตัวเลือกการตัดสินใจตามชนิดรายการ (ตรงกับ POST /approvals/decisions).
 * @param item รายการ
 * @returns ตัวเลือก
 */
function optionsFor(item: ApprovalItem): DecisionOption[] {
  // Step 1: แยกตามชนิด
  switch (item.type) {
    case 'EFFECTIVENESS':
      return [
        { decision: 'PASS', label: 'ผ่าน', tone: 'primary', needsComment: false },
        { decision: 'FAIL', label: 'ไม่ผ่าน', tone: 'danger', needsComment: true },
      ];
    case 'REJECT':
      return [{ decision: 'APPROVE', label: 'ยืนยันไม่รับดำเนินการ', tone: 'danger', needsComment: true }];
    case 'REOPEN':
      return [{ decision: 'APPROVE', label: 'ยืนยันเปิดใหม่', tone: 'primary', needsComment: true }];
    default:
      return [
        { decision: 'APPROVE', label: 'อนุมัติ', tone: 'primary', needsComment: false },
        { decision: 'RETURN', label: 'ส่งกลับแก้ไข', tone: 'danger', needsComment: true },
      ];
  }
}

/**
 * หน้ารออนุมัติ: คิวงานของผู้ทบทวน ปุ่มที่ทำไม่ได้แสดงเหตุผลจาก backend (เช่น ไม่ใช่บทบาทที่อนุมัติได้).
 * @returns JSX
 */
export function ApprovalsPage() {
  // Step 1: โหลดข้อมูล
  const { actor, yearFormat } = useSession();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => getApprovals(), [actor?.id]);
  const errText = useErrorText(error);
  const [open, setOpen] = useState<{ item: ApprovalItem; opt: DecisionOption } | null>(null);
  const [comment, setComment] = useState('');
  const [approvedDate, setApprovedDate] = useState(todayIso());
  const [evidence, setEvidence] = useState<EvidenceInput>(EMPTY_EVIDENCE);
  const [busy, setBusy] = useState(false);

  // Step 2: ส่งการตัดสินใจ
  const submit = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await decide({
        type: open.item.type,
        carId: open.item.carId,
        version: open.item.carVersion,
        targetId: open.item.targetId,
        decision: open.opt.decision,
        comment,
        ...(open.item.type === 'PROBLEM_SELECTION' ? { approvedDate } : {}),
        ...(open.item.type === 'REOPEN' && evidence.title.trim() ? { evidence: [evidence] } : {}),
      });
      toast.show(`${open.opt.label}: ${open.item.carCode} เรียบร้อย`, 'success');
      setOpen(null);
      reload();
    } catch (e: unknown) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  // Step 3: render
  if (loading && !data) return <Skeleton rows={6} />;
  if (errText) return <ErrorState message={errText} onRetry={reload} />;
  const items = data ?? [];
  return (
    <div className="page">
      <h1>รออนุมัติ</h1>
      {!actor && <p className="banner banner-warning">โปรดเลือก &quot;ทำงานในนามของ&quot; ก่อนตัดสินใจ</p>}
      {items.length === 0 ? (
        <EmptyState title="ไม่มีรายการรออนุมัติ">เมื่อมีการขออนุมัติหรือยืนยัน รายการจะแสดงที่นี่</EmptyState>
      ) : (
        <ul className="approval-list" data-testid="approval-list">
          {items.map((it) => (
            <li key={`${it.type}-${it.carId}-${it.targetId ?? ''}`} className="card">
              <div className="section-head">
                <h2>
                  <span className="tag">{APPROVAL_LABEL[it.type]}</span> <Link to={`/cars/${encodeURIComponent(it.carId)}`}>{it.carCode}</Link> {it.carName}
                </h2>
                <StatusBadge status={it.carStatus} />
              </div>
              <p>
                <strong>{it.title}</strong>
              </p>
              {it.detail && <p className="muted">{it.detail}</p>}
              <p className="muted">
                ตั้งแต่ {formatDateTime(it.since, yearFormat)} · บทบาทที่อนุมัติได้: {it.requiredRole ?? '-'}
              </p>
              {it.check.warnings.length > 0 && (
                <ul className="warning-list">
                  {it.check.warnings.map((w) => (
                    <li key={w}>⚠ {w}</li>
                  ))}
                </ul>
              )}
              <div className="button-row">
                {optionsFor(it).map((opt) => (
                  <ActionButton
                    key={opt.decision}
                    tone={opt.tone}
                    // ส่งกลับไม่ต้องผ่านเงื่อนไขหลักฐาน แต่ backend ยังตรวจบทบาทอยู่
                    blockers={opt.decision === 'RETURN' ? [] : it.check.blockers}
                    showReasons={opt.decision !== 'RETURN'}
                    busy={busy}
                    onClick={() => {
                      setOpen({ item: it, opt });
                      setComment('');
                      setEvidence(EMPTY_EVIDENCE);
                    }}
                  >
                    {opt.label}
                  </ActionButton>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={open !== null}
        title={open ? `${open.opt.label}: ${open.item.carCode}` : ''}
        tone={open?.opt.tone ?? 'primary'}
        busy={busy}
        confirmDisabled={(open?.opt.needsComment ?? false) && comment.trim() === ''}
        onCancel={() => { setOpen(null); }}
        onConfirm={() => { void submit(); }}
      >
        <p>{open?.item.title}</p>
        {open?.item.type === 'PROBLEM_SELECTION' && open.opt.decision === 'APPROVE' && (
          <FormField label="วันที่อนุมัติ" required>
            <input type="date" value={approvedDate} max={todayIso()} onChange={(e) => { setApprovedDate(e.target.value); }} />
          </FormField>
        )}
        <FormField label="ความเห็น" required={open?.opt.needsComment ?? false}>
          <textarea rows={3} value={comment} onChange={(e) => { setComment(e.target.value); }} />
        </FormField>
        {open?.item.type === 'REOPEN' && <EvidenceFields value={evidence} onChange={setEvidence} />}
      </ConfirmDialog>
    </div>
  );
}
