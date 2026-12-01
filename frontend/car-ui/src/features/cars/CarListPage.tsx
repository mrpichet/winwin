import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getSettings, listCars } from '../../api/endpoints';
import type { CarLevel, CarStatus, Priority } from '../../api/types';
import { useSession } from '../../app/session';
import { Pager } from '../../components/Pager';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate } from '../../lib/date';
import { useAsync, useDebounced, useErrorText } from '../../lib/hooks';
import { LEVEL_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '../../lib/labels';

const FILTER_KEYS = ['status', 'priority', 'team', 'carLevel', 'projectCode', 'focusId', 'ownerId', 'process', 'overdue', 'sort'] as const;

/**
 * หน้ารายการ CAR: ตัวกรองและหน้าเก็บใน URL, ค้นหาแบบหน่วงเวลา, แบ่งหน้าฝั่ง server.
 * @returns JSX
 */
export function CarListPage() {
  // Step 1: อ่านสถานะจาก URL
  const [params, setParams] = useSearchParams();
  const { yearFormat } = useSession();
  const [q, setQ] = useState(params.get('q') ?? '');
  const debouncedQ = useDebounced(q, 350);
  const page = Number(params.get('page') ?? '0') || 0;
  const settings = useAsync(() => getSettings(), []);
  // Step 2: เมื่อคำค้นหลังหน่วงเปลี่ยน ให้เขียนลง URL และกลับหน้าแรก
  useEffect(() => {
    const current = params.get('q') ?? '';
    if (current !== debouncedQ) {
      const next = new URLSearchParams(params);
      if (debouncedQ) next.set('q', debouncedQ);
      else next.delete('q');
      next.delete('page');
      setParams(next, { replace: true });
    }
  }, [debouncedQ, params, setParams]);
  // Step 3: โหลดรายการตาม URL
  const key = params.toString();
  const { data, loading, error, reload } = useAsync(
    (signal) =>
      listCars(
        {
          q: params.get('q') ?? '',
          status: (params.get('status') ?? '') as CarStatus | '',
          priority: (params.get('priority') ?? '') as Priority | '',
          team: params.get('team') ?? '',
          carLevel: (params.get('carLevel') ?? '') as CarLevel | '',
          projectCode: params.get('projectCode') ?? '',
          focusId: params.get('focusId') ?? '',
          ownerId: params.get('ownerId') ?? '',
          process: params.get('process') ?? '',
          ...(params.get('overdue') === 'true' ? { overdue: true } : {}),
          sort: params.get('sort') ?? '-updatedAt',
          page,
          size: 20,
        },
        signal,
      ),
    [key],
  );
  const errText = useErrorText(error);
  /**
   * ตั้งค่าตัวกรองหนึ่งตัวใน URL.
   * @param name ชื่อ
   * @param value ค่า (ว่าง = ลบ)
   */
  const setFilter = (name: string, value: string) => {
    // Step 1: คัดลอก params แล้วแก้
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page');
    setParams(next);
  };
  const s = settings.data;
  // Step 4: render
  return (
    <div className="page">
      <div className="page-head">
        <h1>รายการ CAR</h1>
        <Link className="btn btn-primary" to="/cars/new">
          + สร้าง CAR
        </Link>
      </div>
      <form className="filters" role="search" aria-label="ค้นหาและกรอง CAR" onSubmit={(e) => { e.preventDefault(); }}>
        <label className="filter-q">
          <span>ค้นหา</span>
          <input
            type="search"
            value={q}
            placeholder="รหัส ชื่อ หรือรายละเอียดปัญหา"
            onChange={(e) => {
              setQ(e.target.value);
            }}
          />
        </label>
        <label>
          <span>สถานะ</span>
          <select value={params.get('status') ?? ''} onChange={(e) => { setFilter('status', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {(Object.keys(STATUS_LABEL) as CarStatus[]).map((st) => (
              <option key={st} value={st}>
                {STATUS_LABEL[st]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>ระดับ CAR</span>
          <select value={params.get('carLevel') ?? ''} onChange={(e) => { setFilter('carLevel', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {(Object.keys(LEVEL_LABEL) as CarLevel[]).map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>โครงการ</span>
          <select value={params.get('projectCode') ?? ''} onChange={(e) => { setFilter('projectCode', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {s?.projects.map((p) => (
              <option key={p.code} value={p.code}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Org Focus</span>
          <select value={params.get('focusId') ?? ''} onChange={(e) => { setFilter('focusId', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {s?.organizationalFocus.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>ความสำคัญ</span>
          <select value={params.get('priority') ?? ''} onChange={(e) => { setFilter('priority', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>ทีม</span>
          <select value={params.get('team') ?? ''} onChange={(e) => { setFilter('team', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {s?.teams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>เจ้าของ CAR</span>
          <select value={params.get('ownerId') ?? ''} onChange={(e) => { setFilter('ownerId', e.target.value); }}>
            <option value="">ทั้งหมด</option>
            {s?.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label className="filter-check">
          <input
            type="checkbox"
            checked={params.get('overdue') === 'true'}
            onChange={(e) => { setFilter('overdue', e.target.checked ? 'true' : ''); }}
          />
          <span>เฉพาะที่เกินกำหนด</span>
        </label>
        <label>
          <span>เรียงตาม</span>
          <select value={params.get('sort') ?? '-updatedAt'} onChange={(e) => { setFilter('sort', e.target.value); }}>
            <option value="-updatedAt">แก้ไขล่าสุด</option>
            <option value="-createdAt">สร้างล่าสุด</option>
            <option value="carCode">รหัส CAR</option>
            <option value="-score">คะแนนความสำคัญ (มาก→น้อย)</option>
            <option value="dueDate">กำหนดเสร็จใกล้สุด</option>
            <option value="status">สถานะ</option>
          </select>
        </label>
        {FILTER_KEYS.some((k) => params.get(k)) || params.get('q') ? (
          <button
            type="button"
            className="btn btn-link"
            onClick={() => {
              setQ('');
              setParams(new URLSearchParams());
            }}
          >
            ล้างตัวกรอง
          </button>
        ) : null}
      </form>
      {loading && !data ? (
        <Skeleton rows={8} />
      ) : errText ? (
        <ErrorState message={errText} onRetry={reload} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="ไม่พบ CAR ตามเงื่อนไข">
          <p className="muted">ลองเปลี่ยนคำค้นหรือล้างตัวกรอง</p>
        </EmptyState>
      ) : (
        <>
          <div className="table-wrap" aria-busy={loading}>
            <table className="table" data-testid="car-table">
              <caption className="visually-hidden">รายการ CAR</caption>
              <thead>
                <tr>
                  <th scope="col">รหัส</th>
                  <th scope="col">ชื่อ CAR</th>
                  <th scope="col">ระดับ</th>
                  <th scope="col">โครงการ</th>
                  <th scope="col">Org Focus</th>
                  <th scope="col">สถานะ</th>
                  <th scope="col">ความสำคัญ</th>
                  <th scope="col">เจ้าของ</th>
                  <th scope="col">มาตรการ</th>
                  <th scope="col">กำหนดถัดไป</th>
                  <th scope="col">แก้ไขล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className={c.overdueActions > 0 ? 'row-danger-soft' : undefined}>
                    <td>
                      <Link to={`/cars/${c.id}`}>{c.carCode}</Link>
                    </td>
                    <td>
                      {c.carName}
                      {c.recurring && <span className="tag tag-warning">ซ้ำ</span>}
                      {c.roundNo > 1 && <span className="tag">รอบ {c.roundNo}</span>}
                    </td>
                    <td>{c.carLevel ? LEVEL_LABEL[c.carLevel] : '-'}</td>
                    <td>{c.projectCode ?? '-'}</td>
                    <td>{c.focusName ?? '-'}</td>
                    <td>
                      <StatusBadge status={c.status} previous={c.previousStatus} />
                    </td>
                    <td>
                      {PRIORITY_LABEL[c.priority]}
                      {c.priorityScore !== null && <span className="muted"> ({c.priorityScore})</span>}
                    </td>
                    <td>{c.ownerName ?? '-'}</td>
                    <td>
                      {c.openActions}
                      {c.overdueActions > 0 && <span className="tag tag-danger">เกิน {c.overdueActions}</span>}
                    </td>
                    <td>{formatDate(c.nextDueDate, yearFormat)}</td>
                    <td>{formatDate(c.updatedAt, yearFormat)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            page={data.page}
            totalPages={data.totalPages}
            totalItems={data.totalItems}
            onPage={(p) => {
              const next = new URLSearchParams(params);
              if (p > 0) next.set('page', String(p));
              else next.delete('page');
              setParams(next);
            }}
          />
        </>
      )}
    </div>
  );
}
