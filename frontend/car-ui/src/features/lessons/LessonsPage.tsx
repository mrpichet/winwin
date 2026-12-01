import { Link, useSearchParams } from 'react-router';
import { getLessons } from '../../api/endpoints';
import { useSession } from '../../app/session';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { formatDate } from '../../lib/date';
import { useAsync, useDebounced, useErrorText } from '../../lib/hooks';

/**
 * หน้าคลังบทเรียน: ค้นหาบทเรียน สาเหตุ และมาตรการจาก CAR ที่ปิดแล้ว (คำค้นเก็บใน URL และหน่วงเวลาค้นหา).
 * @returns JSX
 */
export function LessonsPage() {
  // Step 1: คำค้นใน URL
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const debounced = useDebounced(q, 300);
  const { yearFormat } = useSession();
  const { data, loading, error, reload } = useAsync(() => getLessons(debounced), [debounced]);
  const errText = useErrorText(error);
  // Step 2: render
  return (
    <div className="page">
      <h1>คลังบทเรียน (Lessons Learned)</h1>
      <div className="filters">
        <label className="filter-q">
          ค้นหา{' '}
          <input
            type="search"
            value={q}
            placeholder="คำค้น เช่น ชื่อปัญหา สาเหตุ ทีม"
            onChange={(e) => {
              setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
            }}
          />
        </label>
      </div>
      {loading && !data && <Skeleton rows={5} />}
      {errText && <ErrorState message={errText} onRetry={reload} />}
      {data && data.length === 0 && <EmptyState title="ไม่พบบทเรียน">ลองเปลี่ยนคำค้น หรือบันทึกบทเรียนในแท็บ &quot;ต้นทุนและบทเรียน&quot; ของ CAR</EmptyState>}
      {data && data.length > 0 && (
        <ul className="lesson-list" aria-live="polite">
          {data.map((l) => (
            <li key={l.carId} className="card">
              <h2>
                <Link to={`/cars/${encodeURIComponent(l.carId)}`}>{l.carCode}</Link> {l.carName}
              </h2>
              <p className="muted">
                ปิดเมื่อ {formatDate(l.closedAt?.slice(0, 10), yearFormat)} · ทีม {l.team ?? '-'} · กระบวนการ {l.process ?? '-'} · Org Focus{' '}
                {l.focusName ?? '-'}
              </p>
              <p className="pre">{l.lessons ?? 'ยังไม่ได้บันทึกบทเรียน'}</p>
              {l.causes.length > 0 && <p>สาเหตุ: {l.causes.join(' · ')}</p>}
              {l.actions.length > 0 && <p>มาตรการ: {l.actions.join(' · ')}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
