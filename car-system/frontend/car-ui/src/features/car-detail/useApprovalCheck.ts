import { getApprovals } from '../../api/endpoints';
import type { ApprovalType, RuleResult } from '../../api/types';
import { useAsync } from '../../lib/hooks';

/**
 * ผลตรวจกฎของรายการรออนุมัติ (จาก backend) สำหรับ CAR นี้ — ใช้เปิด/ปิดปุ่มอนุมัติพร้อมเหตุผล.
 * @param carId id ของ CAR
 * @param version เวอร์ชัน CAR (โหลดใหม่เมื่อเปลี่ยน)
 * @param actorId ผู้กระทำ (โหลดใหม่เมื่อเปลี่ยน)
 * @returns ฟังก์ชันหาผลตรวจตามชนิดและเป้าหมาย
 */
export function useApprovalCheck(
  carId: string,
  version: number,
  actorId: string | undefined,
): (type: ApprovalType, targetId?: string | null) => RuleResult | null {
  // Step 1: โหลดรายการรออนุมัติ
  const { data } = useAsync(() => getApprovals(), [carId, version, actorId]);
  // Step 2: ฟังก์ชันค้นหา
  return (type, targetId) => {
    const item = (data ?? []).find(
      (a) => a.carId === carId && a.type === type && (targetId === undefined || a.targetId === targetId),
    );
    return item ? item.check : null;
  };
}
