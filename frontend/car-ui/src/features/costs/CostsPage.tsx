import { Link } from 'react-router';
import { getCosts } from '../../api/endpoints';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatBaht, formatNumber } from '../../lib/format';
import { useAsync, useErrorText } from '../../lib/hooks';

/**
 * หน้าต้นทุน: COPQ ต้นทุนมาตรการ และผลประโยชน์สุทธิของทุก CAR (คำนวณโดย backend พร้อมแสดงสูตร).
 * @returns JSX
 */
export function CostsPage() {
  // Step 1: โหลดข้อมูล
  const { data, loading, error, reload } = useAsync(() => getCosts(), []);
  const errText = useErrorText(error);
  if (loading && !data) return <Skeleton rows={6} />;
  if (errText) return <ErrorState message={errText} onRetry={reload} />;
  const items = data ?? [];
  const total = items.reduce(
    (acc, c) => ({ copq: acc.copq + c.summary.copq, action: acc.action + c.summary.actionCost, net: acc.net + c.summary.netBenefit }),
    { copq: 0, action: 0, net: 0 },
  );
  // Step 2: render
  return (
    <div className="page">
      <h1>ต้นทุนคุณภาพ</h1>
      {items.length === 0 ? (
        <EmptyState title="ยังไม่มีข้อมูลต้นทุน" />
      ) : (
        <>
          <p className="muted">{items[0]?.formula}</p>
          <div className="table-wrap">
            <table className="table" data-testid="costs-table">
              <thead>
                <tr>
                  <th scope="col">CAR</th>
                  <th scope="col">สถานะ</th>
                  <th scope="col" className="num">COPQ</th>
                  <th scope="col" className="num">ต้นทุนมาตรการ</th>
                  <th scope="col" className="num">ผลประโยชน์สุทธิ</th>
                  <th scope="col" className="num">อัตราส่วน</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.carId}>
                    <td>
                      <Link to={`/cars/${encodeURIComponent(c.carId)}?tab=costs`}>{c.carCode}</Link> {c.carName}
                    </td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="num">{formatBaht(c.summary.copq)}</td>
                    <td className="num">{formatBaht(c.summary.actionCost)}</td>
                    <td className={`num${c.summary.netBenefit < 0 ? ' error-text' : ''}`}>{formatBaht(c.summary.netBenefit)}</td>
                    <td className="num">{c.summary.benefitRatio === null ? '-' : formatNumber(c.summary.benefitRatio)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    รวม
                  </th>
                  <td className="num">{formatBaht(total.copq)}</td>
                  <td className="num">{formatBaht(total.action)}</td>
                  <td className="num">{formatBaht(total.net)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
