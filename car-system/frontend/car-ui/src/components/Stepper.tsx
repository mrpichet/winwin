import type { CarStatus } from '../api/types';
import { MAIN_FLOW, STATUS_LABEL } from '../lib/labels';

/**
 * แถบขั้นตอน workflow หลัก: แสดงขั้นที่ผ่านแล้ว ขั้นปัจจุบัน และขั้นต่อไป.
 * @param props สถานะปัจจุบันและสถานะก่อนพัก
 * @returns JSX
 */
export function Stepper({ status, previousStatus }: { status: CarStatus; previousStatus?: CarStatus | null }) {
  // Step 1: หาขั้นอ้างอิง (พักใช้สถานะก่อนหน้า, ปฏิเสธไม่มีขั้น)
  const effective = status === 'ON_HOLD' ? (previousStatus ?? 'DRAFT') : status;
  const currentIndex = MAIN_FLOW.indexOf(effective);
  // Step 2: render รายการขั้นตอนแบบ ordered list
  return (
    <nav aria-label="ขั้นตอนของ CAR" className="stepper">
      {status === 'REJECTED' && <p className="stepper-note">CAR นี้ไม่รับดำเนินการ (สถานะสิ้นสุด)</p>}
      {status === 'ON_HOLD' && <p className="stepper-note">พักไว้ — นับเวลาเกินกำหนดหยุดชั่วคราว</p>}
      <ol>
        {MAIN_FLOW.map((s, i) => {
          const state = currentIndex < 0 ? 'todo' : i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo';
          return (
            <li key={s} className={`step step-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="step-index" aria-hidden="true">
                {state === 'done' ? '✓' : i + 1}
              </span>
              <span className="step-label">{STATUS_LABEL[s]}</span>
              <span className="visually-hidden">
                {state === 'done' ? ' (เสร็จแล้ว)' : state === 'current' ? ' (ขั้นปัจจุบัน)' : ''}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
