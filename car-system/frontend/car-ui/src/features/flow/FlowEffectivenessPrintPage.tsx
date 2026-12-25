import { useParams } from 'react-router';
import { getFlow } from '../../api/flowApi';
import { formatCarCode } from '../../api/flowTypes';
import { ErrorState, Skeleton } from '../../components/States';
import { useAsync, useErrorText } from '../../lib/hooks';
import { formatDate } from '../../lib/date';
import { useSession } from '../../app/session';

/** Print-friendly effectiveness summary; the browser can save this page as a PDF. */
export function FlowEffectivenessPrintPage() {
  const { id = '' } = useParams();
  const { yearFormat } = useSession();
  const state = useAsync((signal) => getFlow(id, signal), [id]);
  const error = useErrorText(state.error);

  if (state.loading && !state.data) return <Skeleton rows={5} />;
  if (error || !state.data) return <ErrorState message={error ?? 'ไม่พบ CAR Flow'} onRetry={state.reload} />;
  const flow = state.data;
  const result = flow.effectiveness;
  if (!result) return <ErrorState message="ยังไม่มีผลการตรวจประสิทธิผลที่บันทึกไว้" onRetry={state.reload} />;

  return (
    <article className="print-page">
      <div className="print-toolbar no-print">
        <button type="button" className="btn btn-primary" onClick={() => { window.print(); }}>
          พิมพ์ / บันทึก PDF
        </button>
      </div>
      <header>
        <h1>สรุปผลการตรวจประสิทธิผล</h1>
        <p>{formatCarCode(flow.code)} · {flow.title}</p>
        <p>วันที่ตรวจ: {formatDate(result.checkedOn, yearFormat)}</p>
      </header>
      <section>
        <h2>ผลการตรวจ</h2>
        <p className={`banner ${result.effective ? '' : 'banner-warning'}`}>
          <strong>{result.effective ? 'มาตรการได้ผล' : 'ยังไม่ได้ผลครบทุกตัวชี้วัด'}</strong>
          {result.conclusion ? ` — ${result.conclusion}` : ''}
        </p>
        <table className="table table-compact">
          <thead>
            <tr>
              <th scope="col">ตัวชี้วัด</th>
              <th scope="col">ค่าก่อน</th>
              <th scope="col">ค่าหลัง</th>
              <th scope="col">ทิศทางที่ดี</th>
              <th scope="col">การเปลี่ยนแปลง</th>
              <th scope="col">ผล</th>
            </tr>
          </thead>
          <tbody>
            {result.measures.map((measure) => (
              <tr key={measure.id}>
                <td>{measure.metric}</td>
                <td>{measure.before}</td>
                <td>{measure.after}</td>
                <td>{measure.lowerIsBetter ? 'ค่าน้อยดีกว่า' : 'ค่ามากดีกว่า'}</td>
                <td>{measure.changePercent === null ? '-' : `${measure.changePercent.toFixed(2)}%`}</td>
                <td>{measure.improved ? 'ดีขึ้น' : 'ยังไม่ดีขึ้น'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </article>
  );
}
