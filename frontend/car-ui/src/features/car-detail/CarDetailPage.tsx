import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { getCar, getSettings } from '../../api/endpoints';
import { ApiError, errorMessage } from '../../api/errors';
import type { CarDetail, Settings } from '../../api/types';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { ErrorState, Skeleton } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { Stepper } from '../../components/Stepper';
import { Tabs, type TabDef } from '../../components/Tabs';
import { formatDate, formatDateTime } from '../../lib/date';
import { LEVEL_LABEL, PRIORITY_LABEL, label } from '../../lib/labels';
import { ActionsTab } from './ActionsTab';
import { AnalysisTab } from './AnalysisTab';
import { CarContext, type CarDetailCtx } from './context';
import { CostsTab } from './CostsTab';
import { HistoryTab } from './HistoryTab';
import { InfoTab } from './InfoTab';
import { SelectProblemTab } from './SelectProblemTab';
import { TransitionPanel } from './TransitionPanel';

/** แท็บของหน้ารายละเอียด — แท็บแรกคือ "คัดเลือกปัญหา (Select Problem)". */
const TABS: TabDef[] = [
  { id: 'select', label: 'คัดเลือกปัญหา (Select Problem)' },
  { id: 'info', label: 'ข้อมูลทั่วไป' },
  { id: 'analysis', label: 'วิเคราะห์สาเหตุ' },
  { id: 'actions', label: 'มาตรการและประสิทธิผล' },
  { id: 'costs', label: 'ต้นทุนและบทเรียน' },
  { id: 'history', label: 'ประวัติ' },
];

/**
 * หน้ารายละเอียด CAR: ส่วนหัว, stepper, แผงเปลี่ยนสถานะ และแท็บ (แท็บที่เลือกเก็บใน URL `?tab=`).
 * จัดการ 409 (ข้อมูลถูกแก้จากที่อื่น) ด้วยแถบให้โหลดใหม่ และ 422 ด้วย toast ที่แสดง blockers จาก backend.
 * @returns JSX
 */
export function CarDetailPage() {
  // Step 1: พารามิเตอร์และ state
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') ?? 'select') : 'select';
  const { actor, yearFormat } = useSession();
  const toast = useToast();
  const [detail, setDetail] = useState<CarDetail | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [tick, setTick] = useState(0);

  // Step 2: โหลดรายละเอียด (โหลดใหม่เมื่อเปลี่ยนผู้กระทำ เพราะผลตรวจกฎขึ้นกับบทบาท)
  useEffect(() => {
    let alive = true;
    setError(null);
    Promise.all([getCar(id), getSettings().catch(() => null)])
      .then(([d, s]) => {
        if (!alive) return;
        setDetail(d);
        setSettings(s);
        setConflict(false);
      })
      .catch((e: unknown) => {
        if (alive) setError(e);
      });
    return () => {
      alive = false;
    };
  }, [id, actor?.id, tick]);

  const reload = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  // Step 3: ตัวช่วยเรียกคำสั่งแก้ไขแบบรวมศูนย์
  const run = useCallback<CarDetailCtx['run']>(
    async (fn, success) => {
      if (!detail) return false;
      setBusy(true);
      try {
        const next = await fn(detail.car.version);
        setDetail(next);
        toast.show(success, 'success');
        return true;
      } catch (e: unknown) {
        if (e instanceof ApiError && e.kind === 'conflict') {
          setConflict(true);
        }
        toast.show(errorMessage(e), 'error');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [detail, toast],
  );

  const ctx = useMemo<CarDetailCtx | null>(
    () => (detail ? { detail, settings, busy, run } : null),
    [detail, settings, busy, run],
  );

  // Step 4: สถานะโหลด/ผิดพลาด
  if (error && !detail) {
    return <ErrorState message={errorMessage(error)} onRetry={reload} />;
  }
  if (!ctx || !detail) {
    return <Skeleton rows={10} />;
  }
  const car = detail.car;

  // Step 5: render
  return (
    <CarContext.Provider value={ctx}>
      <div className="page car-detail">
        <nav aria-label="breadcrumb" className="breadcrumb">
          <Link to="/cars">รายการ CAR</Link> / <span>{car.carCode}</span>
        </nav>
        <div className="page-head">
          <div>
            <h1>
              <span className="car-code">{car.carCode}</span> {car.carName}
            </h1>
            <p className="muted">
              {label(LEVEL_LABEL, car.carLevel)}
              {car.projectCode ? ` · โครงการ ${car.projectCode}${car.projectName ? ` (${car.projectName})` : ''}` : ''} · ความสำคัญ{' '}
              {PRIORITY_LABEL[car.priority]} · รอบที่ {car.currentRound} · เวอร์ชัน {car.version}
            </p>
          </div>
          <div className="button-row">
            <StatusBadge status={car.status} previous={car.previousStatus} />
            <Link className="btn" to={`/cars/${encodeURIComponent(car.id)}/print`} target="_blank" rel="noopener noreferrer">
              พิมพ์ / PDF
            </Link>
            <Link className="btn" to={`/workflow-evidence?car=${encodeURIComponent(car.id)}`}>
              หลักฐาน workflow
            </Link>
          </div>
        </div>

        {conflict && (
          <div className="banner banner-warning" role="alert" data-testid="conflict-banner">
            ข้อมูล CAR นี้ถูกแก้ไขจากที่อื่น (เช่น อีกแท็บหรือผู้ใช้อื่น) — โปรดโหลดข้อมูลล่าสุดก่อนแก้ไขต่อ{' '}
            <button type="button" className="btn btn-primary" onClick={reload}>
              โหลดข้อมูลล่าสุด
            </button>
          </div>
        )}
        {car.hold && (
          <div className="banner banner-warning" role="status">
            CAR พักอยู่ตั้งแต่ {formatDateTime(car.hold.since, yearFormat)} เหตุผล: {car.hold.reason} · กำหนดทบทวน{' '}
            {formatDate(car.hold.expectedReviewDate, yearFormat)}
          </div>
        )}
        {detail.warnings.length > 0 && (
          <ul className="banner banner-warning inline-list" aria-label="คำเตือน">
            {detail.warnings.map((w) => (
              <li key={w}>⚠ {w}</li>
            ))}
          </ul>
        )}

        <Stepper status={car.status} previousStatus={car.previousStatus} />
        <TransitionPanel />

        <Tabs
          tabs={TABS}
          active={tab}
          label="ส่วนของ CAR"
          onChange={(t) => {
            const next = new URLSearchParams(params);
            next.set('tab', t);
            setParams(next, { replace: true });
          }}
        >
          {tab === 'select' && <SelectProblemTab key={car.version} />}
          {tab === 'info' && <InfoTab key={car.version} />}
          {tab === 'analysis' && <AnalysisTab />}
          {tab === 'actions' && <ActionsTab />}
          {tab === 'costs' && <CostsTab key={car.version} />}
          {tab === 'history' && <HistoryTab />}
        </Tabs>
      </div>
    </CarContext.Provider>
  );
}
