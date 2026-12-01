import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { carApi, listCars } from '../../api/endpoints';
import { errorMessage } from '../../api/errors';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../lib/date';
import { useAsync, useErrorText } from '../../lib/hooks';
import { CHANNEL_LABEL, STATUS_LABEL } from '../../lib/labels';

/**
 * หน้าหลักฐานการทำงานตาม workflow: การอนุมัติทุกขั้น วิธีวิเคราะห์ที่ใช้ ประวัติสถานะ และ audit log ของ CAR หนึ่งใบ
 * (ใช้ประกอบการทบทวนกระบวนการ — ไม่ใช่การรับรองว่าองค์กรเป็นไปตามมาตรฐานใด).
 * @returns JSX
 */
export function WorkflowEvidencePage() {
  // Step 1: CAR ที่เลือกเก็บใน URL `?car=`
  const [params, setParams] = useSearchParams();
  const carId = params.get('car') ?? '';
  const { yearFormat } = useSession();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const cars = useAsync(() => listCars({ size: 100, sort: '-updatedAt' }), []);
  const ev = useAsync(() => (carId ? carApi.workflowEvidence(carId) : Promise.resolve(null)), [carId]);
  const errText = useErrorText(ev.error);
  const data = ev.data;
  /**
   * ชื่อผู้ใช้จากตารางในผลลัพธ์.
   * @param id id ผู้ใช้
   * @returns ชื่อ
   */
  const nameOf = (id: string | null) => (id ? (data?.userNames[id] ?? id) : '-');
  // Step 2: render
  return (
    <div className="page">
      <h1>หลักฐานการทำงานตาม workflow</h1>
      <div className="filters">
        <label>
          เลือก CAR{' '}
          <select
            value={carId}
            onChange={(e) => {
              setParams(e.target.value ? { car: e.target.value } : {});
            }}
          >
            <option value="">— เลือก —</option>
            {(cars.data?.items ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.carCode} — {c.carName}
              </option>
            ))}
          </select>
        </label>
        {carId && (
          <button
            type="button"
            className="btn"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              carApi
                .exportWorkflowEvidence(carId)
                .catch((e: unknown) => { toast.show(errorMessage(e), 'error'); })
                .finally(() => { setExporting(false); });
            }}
          >
            ส่งออก CSV
          </button>
        )}
      </div>
      {!carId && <EmptyState title="เลือก CAR เพื่อดูหลักฐาน" />}
      {carId && ev.loading && !data && <Skeleton rows={6} />}
      {errText && <ErrorState message={errText} onRetry={ev.reload} />}
      {data && (
        <>
          <section className="card">
            <h2>
              <Link to={`/cars/${encodeURIComponent(data.car.id)}`}>{data.car.carCode}</Link> {data.car.carName}{' '}
              <StatusBadge status={data.car.status} previous={data.car.previousStatus} />
            </h2>
            <p>
              วิธีวิเคราะห์ที่ใช้: {data.methodsUsed.length > 0 ? data.methodsUsed.join(', ') : '-'} · รอบวิเคราะห์ {data.car.rounds.length} รอบ
            </p>
          </section>
          <section className="card">
            <h2>การอนุมัติและการตัดสินใจ</h2>
            {data.approvals.length === 0 ? (
              <p className="muted">ยังไม่มีการอนุมัติ</p>
            ) : (
              <div className="table-wrap">
                <table className="table table-compact" data-testid="approval-records">
                  <thead>
                    <tr>
                      <th scope="col">เวลา</th>
                      <th scope="col">รายการ</th>
                      <th scope="col">รอบ</th>
                      <th scope="col">ผล</th>
                      <th scope="col">โดย</th>
                      <th scope="col">รายละเอียด</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.approvals.map((a, i) => (
                      <tr key={`${a.type}-${String(i)}`}>
                        <td>{formatDateTime(a.at, yearFormat)}</td>
                        <td>{a.type}</td>
                        <td>{a.round}</td>
                        <td>{a.decision}</td>
                        <td>{a.byName ?? nameOf(a.by)}</td>
                        <td>
                          {a.detail ?? '-'}
                          {a.warnings.length > 0 && <div className="warning-text">⚠ {a.warnings.join(' / ')}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="card">
            <h2>ประวัติสถานะ</h2>
            <ol>
              {data.car.statusHistory.map((h, i) => (
                <li key={`${h.at}-${String(i)}`}>
                  {formatDateTime(h.at, yearFormat)}: {h.from ? STATUS_LABEL[h.from] : 'เริ่ม'} → {STATUS_LABEL[h.to]} ({nameOf(h.actorId)})
                  {h.reason ? ` — ${h.reason}` : ''}
                </li>
              ))}
            </ol>
          </section>
          <section className="card">
            <h2>Audit log</h2>
            <div className="table-wrap">
              <table className="table table-compact">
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
                  {data.audit.map((a) => (
                    <tr key={a.id}>
                      <td>{formatDateTime(a.at, yearFormat)}</td>
                      <td>
                        {a.actorName ?? nameOf(a.actorId)}
                        {a.onBehalfOf && <div className="muted">ในนามของ {nameOf(a.onBehalfOf)}</div>}
                      </td>
                      <td>{CHANNEL_LABEL[a.channel]}</td>
                      <td>{a.action}</td>
                      <td>{a.detail ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
