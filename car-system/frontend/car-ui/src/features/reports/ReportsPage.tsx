import { useState } from 'react';
import { exportReport, getOnHold } from '../../api/endpoints';
import { errorMessage } from '../../api/errors';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { Link } from 'react-router';
import { formatDate } from '../../lib/date';
import { useAsync } from '../../lib/hooks';
import { STATUS_LABEL } from '../../lib/labels';

/** รายงานที่ส่งออกได้ (ตรงกับ GET /reports/types). */
const REPORTS: { type: string; title: string; description: string }[] = [
  { type: 'cars', title: 'รายการ CAR ทั้งหมด', description: 'สถานะ ความสำคัญ เจ้าของ ทีม กระบวนการ และวันที่สำคัญ' },
  { type: 'actions', title: 'มาตรการแก้ไข', description: 'มาตรการทุกรายการพร้อมผู้รับผิดชอบ กำหนดเสร็จ และ KPI' },
  { type: 'overdue', title: 'มาตรการเกินกำหนด', description: 'เฉพาะมาตรการที่เลยกำหนดและยังไม่เสร็จ' },
  { type: 'on-hold', title: 'CAR ที่พักอยู่', description: 'เหตุผล วันที่พัก และกำหนดทบทวน' },
  { type: 'causes', title: 'สาเหตุ', description: 'สาเหตุ วิธีวิเคราะห์ และจำนวนหลักฐาน' },
  { type: 'effectiveness', title: 'ผลประสิทธิผล', description: 'ค่าที่วัดได้เทียบเกณฑ์ KPI และผลทบทวน' },
  { type: 'costs', title: 'ต้นทุน', description: 'COPQ ต้นทุนมาตรการ และผลประโยชน์สุทธิ' },
  { type: 'recurring', title: 'ปัญหาที่เกิดซ้ำ', description: 'CAR ที่ระบุว่าเกิดซ้ำหรือพบการเกิดซ้ำหลังปิด' },
];

/**
 * หน้ารายงาน: ส่งออก CSV (UTF-8 BOM เปิดใน Excel ได้, ป้องกัน CSV injection ที่ backend) และสรุป CAR ที่พักอยู่.
 * @returns JSX
 */
export function ReportsPage() {
  // Step 1: state
  const toast = useToast();
  const { yearFormat } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const onHold = useAsync(() => getOnHold(), []);
  /**
   * ดาวน์โหลดรายงาน.
   * @param type ชนิด
   */
  const download = async (type: string) => {
    setBusy(type);
    try {
      await exportReport(type);
      toast.show('ดาวน์โหลดรายงานแล้ว', 'success');
    } catch (e: unknown) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  // Step 2: render
  return (
    <div className="page">
      <h1>รายงาน</h1>
      <ul className="report-grid">
        {REPORTS.map((r) => (
          <li key={r.type} className="card">
            <h2>{r.title}</h2>
            <p className="muted">{r.description}</p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy !== null}
              aria-busy={busy === r.type}
              onClick={() => { void download(r.type); }}
            >
              {busy === r.type ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด CSV'}
            </button>
          </li>
        ))}
      </ul>
      <section className="card">
        <h2>CAR ที่พักอยู่ (On Hold)</h2>
        {(onHold.data ?? []).length === 0 ? (
          <p className="muted">ไม่มี CAR ที่พักอยู่</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">CAR</th>
                  <th scope="col">สถานะก่อนพัก</th>
                  <th scope="col">พักมาแล้ว (วัน)</th>
                  <th scope="col">เหตุผล</th>
                  <th scope="col">กำหนดทบทวน</th>
                </tr>
              </thead>
              <tbody>
                {(onHold.data ?? []).map((h) => (
                  <tr key={h.carId} className={h.reviewOverdue || h.longHold ? 'row-warning' : undefined}>
                    <td>
                      <Link to={`/cars/${encodeURIComponent(h.carId)}`}>{h.carCode}</Link> {h.carName}
                    </td>
                    <td>{h.previousStatus ? STATUS_LABEL[h.previousStatus] : '-'}</td>
                    <td>
                      {h.days}
                      {h.longHold && ' (นานเกินเกณฑ์)'}
                    </td>
                    <td>{h.reason ?? '-'}</td>
                    <td>
                      {formatDate(h.expectedReviewDate, yearFormat)}
                      {h.reviewOverdue && ' (เลยกำหนด)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
