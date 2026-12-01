import type { CarStatus } from '../api/types';
import { STATUS_LABEL } from '../lib/labels';

/**
 * ป้ายสถานะ CAR (สีตามกลุ่มสถานะ ข้อความภาษาไทยเสมอ ไม่พึ่งสีอย่างเดียว).
 * @param props status และสถานะก่อนพัก (ถ้ามี)
 * @returns JSX
 */
export function StatusBadge({ status, previous }: { status: CarStatus; previous?: CarStatus | null }) {
  // Step 1: เลือกโทนสีตามกลุ่ม
  const tone =
    status === 'CLOSED'
      ? 'success'
      : status === 'REJECTED'
        ? 'danger'
        : status === 'ON_HOLD'
          ? 'warning'
          : status === 'DRAFT'
            ? 'neutral'
            : 'info';
  // Step 2: ข้อความ (สถานะพักแสดงสถานะก่อนหน้าด้วย)
  const text = status === 'ON_HOLD' && previous ? `${STATUS_LABEL[status]} (จาก ${STATUS_LABEL[previous]})` : STATUS_LABEL[status];
  return (
    <span className={`badge badge-${tone}`} data-status={status}>
      {text}
    </span>
  );
}
