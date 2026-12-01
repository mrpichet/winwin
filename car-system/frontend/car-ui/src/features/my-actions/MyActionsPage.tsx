import { Link } from 'react-router';
import { getMyActions, getNotifications } from '../../api/endpoints';
import { useSession } from '../../app/session';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate } from '../../lib/date';
import { useAsync, useErrorText } from '../../lib/hooks';
import { ACTION_LABEL, VERDICT_LABEL } from '../../lib/labels';

/**
 * หน้างานของฉัน: มาตรการที่ผู้ใช้ปัจจุบันรับผิดชอบ พร้อมการแจ้งเตือนใกล้/เกินกำหนด.
 * @returns JSX
 */
export function MyActionsPage() {
  // Step 1: โหลดข้อมูล (โหลดใหม่เมื่อเปลี่ยนผู้กระทำ)
  const { actor, yearFormat } = useSession();
  const actions = useAsync(() => getMyActions(), [actor?.id]);
  const alerts = useAsync(() => getNotifications(false), [actor?.id]);
  const errText = useErrorText(actions.error);
  if (!actor) {
    return (
      <div className="page">
        <h1>งานของฉัน</h1>
        <EmptyState title="ยังไม่ได้เลือกผู้ใช้">เลือก &quot;ทำงานในนามของ&quot; ที่ส่วนหัวเพื่อดูงานของคุณ</EmptyState>
      </div>
    );
  }
  if (actions.loading && !actions.data) return <Skeleton rows={6} />;
  if (errText) return <ErrorState message={errText} onRetry={actions.reload} />;
  const items = actions.data ?? [];
  // Step 2: render
  return (
    <div className="page">
      <h1>งานของฉัน — {actor.name}</h1>
      {(alerts.data ?? []).length > 0 && (
        <section className="card" aria-label="การแจ้งเตือน">
          <h2>การแจ้งเตือน</h2>
          <ul>
            {(alerts.data ?? []).map((a) => (
              <li key={a.actionId} className={a.level === 'OVERDUE' ? 'error-text' : a.level === 'DUE_SOON' ? 'warning-text' : 'muted'}>
                {a.level === 'OVERDUE' ? '⛔' : a.level === 'DUE_SOON' ? '⏰' : '⏸'} {a.message} —{' '}
                <Link to={`/cars/${encodeURIComponent(a.carId)}?tab=actions`}>{a.carCode}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {items.length === 0 ? (
        <EmptyState title="ไม่มีมาตรการที่ต้องดำเนินการ" />
      ) : (
        <div className="table-wrap">
          <table className="table" data-testid="my-actions-table">
            <thead>
              <tr>
                <th scope="col">CAR</th>
                <th scope="col">มาตรการ</th>
                <th scope="col">สถานะมาตรการ</th>
                <th scope="col">กำหนดเสร็จ</th>
                <th scope="col">เหลือ (วัน)</th>
                <th scope="col">KPI</th>
                <th scope="col">ผลล่าสุด</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.actionId} className={it.alert === 'OVERDUE' ? 'row-danger' : it.alert === 'DUE_SOON' ? 'row-warning' : undefined}>
                  <td>
                    <Link to={`/cars/${encodeURIComponent(it.carId)}?tab=actions`}>{it.carCode}</Link>
                    <div className="muted">{it.carName}</div>
                    <StatusBadge status={it.carStatus} />
                  </td>
                  <td>{it.title}</td>
                  <td>{ACTION_LABEL[it.status]}</td>
                  <td>{formatDate(it.dueDate, yearFormat)}</td>
                  <td>{it.dueDate ? it.daysLeft : '-'}</td>
                  <td>{it.kpiMetric ?? '-'}</td>
                  <td>{it.latestVerdict ? VERDICT_LABEL[it.latestVerdict] : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
