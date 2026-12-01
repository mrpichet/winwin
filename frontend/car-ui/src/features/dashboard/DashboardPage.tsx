import { Link, useNavigate } from 'react-router';
import { getDashboard } from '../../api/endpoints';
import { useSession } from '../../app/session';
import { BarChart } from '../../components/charts/BarChart';
import { BeforeAfterChart } from '../../components/charts/BeforeAfterChart';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { formatDate } from '../../lib/date';
import { formatBaht, formatPercent } from '../../lib/format';
import { useAsync, useErrorText } from '../../lib/hooks';
import { STATUS_LABEL } from '../../lib/labels';

/**
 * การ์ดตัวเลขสรุป.
 * @param props ป้าย ค่า และลิงก์
 * @returns JSX
 */
function StatCard({ label, value, to, tone }: { label: string; value: string; to?: string; tone?: 'danger' | 'warning' }) {
  // Step 1: เนื้อหาการ์ด
  const body = (
    <>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </>
  );
  // Step 2: ถ้ามีลิงก์ให้คลิกได้
  return (
    <li className={`stat-card${tone ? ` stat-${tone}` : ''}`}>
      {to ? <Link to={to}>{body}</Link> : body}
    </li>
  );
}

/**
 * หน้าแดชบอร์ด: การ์ดสรุป กราฟสถานะ/ความสำคัญ/ทีม (คลิกแท่งเพื่อกรองรายการ) ก่อน-หลัง และ CAR ที่พัก.
 * @returns JSX
 */
export function DashboardPage() {
  // Step 1: โหลดข้อมูล
  const { yearFormat } = useSession();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(() => getDashboard(), []);
  const errText = useErrorText(error);
  if (loading && !data) {
    return <Skeleton rows={8} />;
  }
  if (errText || !data) {
    return <ErrorState message={errText ?? 'ไม่พบข้อมูล'} onRetry={reload} />;
  }
  const c = data.cards;
  // Step 2: render
  return (
    <div className="page">
      <h1>แดชบอร์ด</h1>
      <ul className="stat-grid" aria-label="ตัวเลขสรุป">
        <StatCard label="CAR ที่เปิดอยู่" value={String(c.openCars)} to="/cars" />
        <StatCard label="CAR เกินกำหนด" value={String(c.overdueCars)} to="/cars?overdue=true" tone={c.overdueCars > 0 ? 'danger' : undefined} />
        <StatCard label="มาตรการเกินกำหนด" value={String(c.overdueActions)} tone={c.overdueActions > 0 ? 'danger' : undefined} />
        <StatCard label="มาตรการค้างดำเนินการ" value={String(c.pendingActions)} />
        <StatCard label="พักนานเกินเกณฑ์" value={String(c.longOnHold)} tone={c.longOnHold > 0 ? 'warning' : undefined} />
        <StatCard label={`สาเหตุมีหลักฐาน (${c.causeConfirmed}/${c.causeTotal})`} value={formatPercent(c.causeEvidencePercent)} />
        <StatCard label={`ตรวจประสิทธิผลผ่าน (${c.effectivenessPassed}/${c.effectivenessChecked})`} value={formatPercent(c.effectivenessPassPercent)} />
      </ul>
      <div className="grid-2">
        <BarChart
          title="จำนวน CAR ตามสถานะ"
          description="จำนวน CAR ในแต่ละสถานะ กดแท่งเพื่อดูรายการ CAR ในสถานะนั้น"
          data={data.byStatus.map((b) => ({ key: b.key, label: b.label, value: b.value }))}
          valueLabel="จำนวน CAR"
          onSelect={(key) => {
            void navigate(`/cars?status=${encodeURIComponent(key)}`);
          }}
        />
        <BarChart
          title="จำนวน CAR ตามความสำคัญ"
          description="จำนวน CAR แยกตามระดับความสำคัญ กดแท่งเพื่อกรอง"
          data={data.byPriority}
          valueLabel="จำนวน CAR"
          onSelect={(key) => {
            void navigate(`/cars?priority=${encodeURIComponent(key)}`);
          }}
        />
        <BarChart
          title="จำนวน CAR ตามทีม"
          description="จำนวน CAR แยกตามทีม กดแท่งเพื่อกรอง"
          data={data.byTeam}
          valueLabel="จำนวน CAR"
          onSelect={(key) => {
            void navigate(`/cars?team=${encodeURIComponent(key)}`);
          }}
        />
        <BarChart
          title="จำนวน CAR ตามกระบวนการ"
          description="จำนวน CAR แยกตามกระบวนการ กดแท่งเพื่อกรอง"
          data={data.byProcess}
          valueLabel="จำนวน CAR"
          onSelect={(key) => {
            void navigate(`/cars?process=${encodeURIComponent(key)}`);
          }}
        />
        {data.beforeAfter.length > 0 ? (
          <BeforeAfterChart
            data={data.beforeAfter}
            onSelect={(carId) => {
              void navigate(`/cars/${carId}?tab=actions`);
            }}
          />
        ) : (
          <EmptyState title="ยังไม่มีผลวัดก่อน/หลังแก้ไข" />
        )}
        {data.costs.length > 0 ? (
          <BarChart
            title="ต้นทุนคุณภาพที่ไม่ดี (COPQ) ต่อ CAR"
            description="ต้นทุนจากปัญหาของแต่ละ CAR (บาท) กดแท่งเพื่อเปิด CAR"
            data={data.costs.map((x) => ({ key: x.carId, label: x.carCode, value: x.copq }))}
            valueLabel="COPQ"
            format={formatBaht}
            onSelect={(key) => {
              void navigate(`/cars/${key}?tab=costs`);
            }}
          />
        ) : (
          <EmptyState title="ยังไม่มีข้อมูลต้นทุน" />
        )}
        {data.recurringProblems.length > 0 && (
          <BarChart title="ปัญหาที่เกิดซ้ำ" description="หมวดปัญหาที่เกิดซ้ำมากที่สุด" data={data.recurringProblems} valueLabel="จำนวนครั้ง" />
        )}
      </div>
      <section className="card">
        <h2>CAR ที่พักอยู่</h2>
        {data.onHold.length === 0 ? (
          <EmptyState title="ไม่มี CAR ที่พักอยู่" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">CAR</th>
                  <th scope="col">สถานะก่อนพัก</th>
                  <th scope="col">พักมาแล้ว (วัน)</th>
                  <th scope="col">วันที่ทบทวน</th>
                  <th scope="col">เหตุผล</th>
                </tr>
              </thead>
              <tbody>
                {data.onHold.map((h) => (
                  <tr key={h.carId} className={h.reviewOverdue || h.longHold ? 'row-warning' : undefined}>
                    <td>
                      <Link to={`/cars/${h.carId}`}>{h.carCode}</Link> {h.carName}
                    </td>
                    <td>{h.previousStatus ? STATUS_LABEL[h.previousStatus] : '-'}</td>
                    <td>
                      {h.days}
                      {h.longHold && <span className="tag tag-warning">พักนาน</span>}
                    </td>
                    <td>
                      {formatDate(h.expectedReviewDate, yearFormat)}
                      {h.reviewOverdue && <span className="tag tag-danger">เลยวันทบทวน</span>}
                    </td>
                    <td>{h.reason ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card">
        <h2>การแจ้งเตือนมาตรการ</h2>
        {data.alerts.length === 0 ? (
          <EmptyState title="ไม่มีมาตรการใกล้หรือเกินกำหนด" />
        ) : (
          <ul className="alert-list">
            {data.alerts.map((a) => (
              <li key={`${a.carId}-${a.actionId}`} className={`alert alert-${a.level.toLowerCase()}`}>
                <Link to={`/cars/${a.carId}?tab=actions`}>{a.carCode}</Link> — {a.actionTitle} ({a.ownerName ?? '-'}) :{' '}
                {a.message} · กำหนด {formatDate(a.dueDate, yearFormat)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
