import { createContext, useContext } from 'react';
import type { CarDetail, RoundDto, Settings } from '../../api/types';

/** ค่าที่แท็บต่าง ๆ ในหน้ารายละเอียด CAR ใช้ร่วมกัน. */
export interface CarDetailCtx {
  detail: CarDetail;
  settings: Settings | null;
  busy: boolean;
  /**
   * เรียกคำสั่งแก้ไข: ส่ง version ล่าสุดให้ฟังก์ชัน แล้วอัปเดตหน้าจอด้วยผลลัพธ์.
   * คืน true เมื่อสำเร็จ (error ถูกแสดงเป็น toast แล้ว).
   */
  run: (fn: (version: number) => Promise<CarDetail>, success: string) => Promise<boolean>;
}

export const CarContext = createContext<CarDetailCtx | null>(null);

/**
 * ใช้ค่าบริบทของหน้ารายละเอียด CAR.
 * @returns บริบท
 */
export function useCar(): CarDetailCtx {
  // Step 1: ต้องอยู่ใต้ Provider
  const ctx = useContext(CarContext);
  if (!ctx) {
    throw new Error('useCar must be used inside CarContext');
  }
  return ctx;
}

/**
 * รอบวิเคราะห์ปัจจุบันของ CAR.
 * @param detail รายละเอียด
 * @returns รอบปัจจุบัน
 */
export function currentRound(detail: CarDetail): RoundDto | undefined {
  // Step 1: หาตามหมายเลข
  return detail.car.rounds.find((r) => r.number === detail.car.currentRound);
}

/**
 * blockers สำหรับการแก้ไขทั่วไปที่หน้าจอรู้ได้จากสถานะที่ backend ส่งมา (ไม่ใช่การตัดสินกฎ —
 * backend ยังตรวจซ้ำทุกครั้ง; ใช้เพื่ออธิบายปุ่มเท่านั้น).
 * @param detail รายละเอียด
 * @returns ข้อความ (ว่าง = แก้ไขได้)
 */
export function readOnlyReason(detail: CarDetail): string[] {
  // Step 1: ใช้ข้อความจาก candidatesEditable เมื่อเป็นเหตุผลระดับ CAR
  const s = detail.car.status;
  if (s === 'CLOSED') return ['CAR ปิดแล้ว (อ่านอย่างเดียว ยกเว้นบันทึกการเกิดซ้ำและ Reopen)'];
  if (s === 'REJECTED') return ['CAR ไม่รับดำเนินการแล้ว (สถานะสิ้นสุด)'];
  if (s === 'ON_HOLD') return ['CAR พักอยู่ ต้องกลับมาดำเนินการต่อก่อนแก้ไข'];
  return [];
}
