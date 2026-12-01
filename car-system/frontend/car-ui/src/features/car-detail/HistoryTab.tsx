import { useState } from 'react';
import { carApi } from '../../api/endpoints';
import { useSession } from '../../app/session';
import { ActionButton } from '../../components/ActionButton';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { SafeLink } from '../../components/SafeLink';
import { ErrorState, Skeleton } from '../../components/States';
import { formatDate, formatDateTime, todayIso } from '../../lib/date';
import { useAsync, useErrorText } from '../../lib/hooks';
import { CHANNEL_LABEL, STATUS_LABEL } from '../../lib/labels';
import { useCar } from './context';

/**
 * แท็บประวัติ: ประวัติสถานะ, รอบวิเคราะห์, การเปิดใหม่, การตรวจการเกิดซ้ำ และ audit log.
 * @returns JSX
 */
export function HistoryTab() {
  // Step 1: ข้อมูลพื้นฐาน
  const { detail, run, busy } = useCar();
  const { userName, yearFormat } = useSession();
  const car = detail.car;
  const audit = useAsync(() => carApi.audit(car.id), [car.id, car.version]);
  const auditErr = useErrorText(audit.error);
  const [recOpen, setRecOpen] = useState(false);
  const [rec, setRec] = useState({ checkDate: todayIso(), recurred: false, note: '', evidenceUrl: '' });
  // ตรวจการเกิดซ้ำได้เฉพาะ CAR ที่ปิดแล้วและอยู่ในช่วงติดตาม (ข้อมูลจาก backend)
  const recBlockers =
    car.status !== 'CLOSED'
      ? ['บันทึกการเกิดซ้ำได้หลังปิด CAR เท่านั้น']
      : detail.withinFollowUp
        ? []
        : [`พ้นช่วงติดตามแล้ว (สิ้นสุด ${formatDate(detail.followUpEnd, yearFormat)})`];

  // Step 2: render
  return (
    <div className="stack">
      <section className="card">
        <h2>ประวัติสถานะ</h2>
        <div className="table-wrap">
          <table className="table table-compact">
            <thead>
              <tr>
                <th scope="col">เวลา</th>
                <th scope="col">จาก</th>
                <th scope="col">เป็น</th>
                <th scope="col">โดย</th>
                <th scope="col">รอบ</th>
                <th scope="col">เหตุผล</th>
              </tr>
            </thead>
            <tbody>
              {car.statusHistory.map((h, i) => (
                <tr key={`${h.at}-${String(i)}`}>
                  <td>{formatDateTime(h.at, yearFormat)}</td>
                  <td>{h.from ? STATUS_LABEL[h.from] : '-'}</td>
                  <td>{STATUS_LABEL[h.to]}</td>
                  <td>{userName(h.actorId)}</td>
                  <td>{h.roundNo}</td>
                  <td>{h.reason ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>รอบวิเคราะห์</h2>
        <ul className="round-list">
          {car.rounds.map((r) => (
            <li key={r.number}>
              <strong>รอบที่ {r.number}</strong> {r.closed ? <span className="tag">ปิดแล้ว</span> : <span className="tag tag-success">ปัจจุบัน</span>} — เปิดเมื่อ{' '}
              {formatDateTime(r.openedAt, yearFormat)}
              {r.openReason ? ` (${r.openReason})` : ''} · สาเหตุ {r.causes.length} · ผลวิเคราะห์ {r.analyses.length} · มาตรการ {r.actions.length}
              {r.closeReason && <div className="muted">ปิดรอบเพราะ: {r.closeReason}</div>}
            </li>
          ))}
        </ul>
        {car.reopenHistory.length > 0 && (
          <>
            <h3>การเปิดใหม่ (Reopen)</h3>
            <ul>
              {car.reopenHistory.map((r) => (
                <li key={r.at}>
                  {formatDateTime(r.at, yearFormat)} โดย {userName(r.actorId)} → รอบที่ {r.newRound}: {r.reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <h2>ตรวจการเกิดซ้ำหลังปิด</h2>
          <ActionButton blockers={recBlockers} showReasons={false} onClick={() => { setRecOpen(true); }}>
            + บันทึกผลตรวจ
          </ActionButton>
        </div>
        {detail.followUpEnd && (
          <p className="muted">
            ช่วงติดตาม {car.followUpDays} วัน ถึง {formatDate(detail.followUpEnd, yearFormat)}
            {detail.withinFollowUp ? ' (ยังอยู่ในช่วงติดตาม)' : ' (พ้นช่วงติดตามแล้ว)'}
          </p>
        )}
        {recBlockers.length > 0 && <p className="blocker-text">{recBlockers.join(' / ')}</p>}
        {car.recurrenceChecks.length === 0 ? (
          <p className="muted">ยังไม่มีผลตรวจ</p>
        ) : (
          <ul>
            {car.recurrenceChecks.map((r) => (
              <li key={r.id}>
                {formatDate(r.checkDate, yearFormat)}: {r.recurred ? <strong className="error-text">พบการเกิดซ้ำ</strong> : 'ไม่พบการเกิดซ้ำ'}
                {r.note ? ` — ${r.note}` : ''} {r.evidenceUrl && <SafeLink href={r.evidenceUrl}>หลักฐาน</SafeLink>}
                <span className="muted"> ({userName(r.recordedBy)})</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Audit log</h2>
        {audit.loading && !audit.data && <Skeleton rows={3} />}
        {auditErr && <ErrorState message={auditErr} onRetry={audit.reload} />}
        {audit.data && (
          <div className="table-wrap">
            <table className="table table-compact" data-testid="audit-table">
              <thead>
                <tr>
                  <th scope="col">เวลา</th>
                  <th scope="col">ผู้กระทำ</th>
                  <th scope="col">ช่องทาง</th>
                  <th scope="col">การกระทำ</th>
                  <th scope="col">รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                {audit.data.map((a) => (
                  <tr key={a.id}>
                    <td>{formatDateTime(a.at, yearFormat)}</td>
                    <td>
                      {a.actorName ?? a.actorId ?? '-'}
                      {a.onBehalfOf && <div className="muted">ในนามของ {userName(a.onBehalfOf)}</div>}
                    </td>
                    <td>{CHANNEL_LABEL[a.channel]}</td>
                    <td>{a.action}</td>
                    <td>{a.detail ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={recOpen}
        title="บันทึกผลตรวจการเกิดซ้ำ"
        busy={busy}
        confirmText="บันทึก"
        onCancel={() => { setRecOpen(false); }}
        onConfirm={() => {
          void run((version) => carApi.recurrence(car.id, { version, ...rec }), 'บันทึกผลตรวจแล้ว').then((ok) => {
            if (ok) setRecOpen(false);
          });
        }}
      >
        <FormField label="วันที่ตรวจ" required>
          <input type="date" value={rec.checkDate} onChange={(e) => { setRec({ ...rec, checkDate: e.target.value }); }} />
        </FormField>
        <label className="check">
          <input type="checkbox" checked={rec.recurred} onChange={(e) => { setRec({ ...rec, recurred: e.target.checked }); }} />
          พบการเกิดซ้ำ
        </label>
        <FormField label="หมายเหตุ">
          <textarea rows={2} value={rec.note} onChange={(e) => { setRec({ ...rec, note: e.target.value }); }} />
        </FormField>
        <FormField label="ลิงก์หลักฐาน (http/https)">
          <input type="url" value={rec.evidenceUrl} onChange={(e) => { setRec({ ...rec, evidenceUrl: e.target.value }); }} />
        </FormField>
      </ConfirmDialog>
    </div>
  );
}
