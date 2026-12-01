import type { YearFormat } from '../api/types';

/** โซนเวลาที่ใช้แสดงผลเสมอ. */
export const TIME_ZONE = 'Asia/Bangkok';

/**
 * สร้าง locale ของ Intl ตามรูปแบบปี (พ.ศ. ใช้ปฏิทินพุทธ, ค.ศ. ใช้ปฏิทินเกรกอเรียน).
 * @param yearFormat BE หรือ CE
 * @returns locale string
 */
export function localeFor(yearFormat: YearFormat): string {
  // Step 1: เลือกปฏิทินผ่าน Unicode extension
  return yearFormat === 'BE' ? 'th-TH-u-ca-buddhist' : 'th-TH-u-ca-gregory';
}

/**
 * แปลงสตริงวันที่ `YYYY-MM-DD` เป็น Date ที่เที่ยงวันตามเวลากรุงเทพฯ (กันวันเลื่อนจากโซนเวลา).
 * @param value สตริงวันที่หรือวันเวลา
 * @returns Date หรือ null ถ้าไม่ถูกต้อง
 */
export function parseDate(value: string | null | undefined): Date | null {
  // Step 1: ไม่มีค่า
  if (!value) {
    return null;
  }
  // Step 2: วันที่ล้วน → ตีความเป็นเที่ยงวันเวลาไทย
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+07:00`) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * จัดรูปแบบวันที่ (เช่น 1 ธ.ค. 2569).
 * @param value สตริงวันที่หรือวันเวลา
 * @param yearFormat รูปแบบปี
 * @returns ข้อความ หรือ "-" ถ้าไม่มีค่า
 */
export function formatDate(value: string | null | undefined, yearFormat: YearFormat = 'BE'): string {
  // Step 1: แปลงค่า
  const d = parseDate(value);
  if (!d) {
    return '-';
  }
  // Step 2: จัดรูปแบบด้วย Intl โซน Asia/Bangkok
  return new Intl.DateTimeFormat(localeFor(yearFormat), {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/**
 * จัดรูปแบบวันเวลา (เช่น 1 ธ.ค. 2569 17:15).
 * @param value สตริง ISO-8601
 * @param yearFormat รูปแบบปี
 * @returns ข้อความ หรือ "-" ถ้าไม่มีค่า
 */
export function formatDateTime(value: string | null | undefined, yearFormat: YearFormat = 'BE'): string {
  // Step 1: แปลงค่า
  const d = parseDate(value);
  if (!d) {
    return '-';
  }
  // Step 2: จัดรูปแบบพร้อมเวลา 24 ชั่วโมง
  return new Intl.DateTimeFormat(localeFor(yearFormat), {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d);
}

/**
 * วันที่วันนี้ตามเวลากรุงเทพฯ ในรูปแบบ `YYYY-MM-DD` (สำหรับ input type=date).
 * @param now เวลาปัจจุบัน (ทดสอบได้)
 * @returns สตริงวันที่
 */
export function todayIso(now: Date = new Date()): string {
  // Step 1: ใช้ en-CA ให้ได้รูปแบบ YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}

/**
 * บวกจำนวนวันกับวันที่ `YYYY-MM-DD`.
 * @param iso วันที่
 * @param days จำนวนวัน
 * @returns วันที่ใหม่
 */
export function addDays(iso: string, days: number): string {
  // Step 1: คำนวณบนเวลาเที่ยงวันเพื่อตัดปัญหา DST
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
