import { describe, expect, it } from 'vitest';
import { addDays, formatDate, formatDateTime, localeFor, parseDate, todayIso } from './date';

describe('date', () => {
  it('ใช้ปฏิทินพุทธเมื่อเลือก พ.ศ. และเกรกอเรียนเมื่อเลือก ค.ศ.', () => {
    // Step 1: locale
    expect(localeFor('BE')).toBe('th-TH-u-ca-buddhist');
    expect(localeFor('CE')).toBe('th-TH-u-ca-gregory');
  });

  it('แสดงปี พ.ศ. (ค่าเริ่มต้น) และ ค.ศ. ได้ถูกต้อง', () => {
    // Step 1: 2026 = 2569
    expect(formatDate('2026-12-01')).toContain('2569');
    expect(formatDate('2026-12-01', 'CE')).toContain('2026');
  });

  it('วันที่ล้วนไม่เลื่อนวันเพราะโซนเวลา', () => {
    // Step 1: ตีความเป็นเที่ยงวันเวลาไทย
    expect(parseDate('2026-01-01')?.toISOString()).toBe('2026-01-01T05:00:00.000Z');
    expect(formatDate('2026-01-01', 'CE')).toMatch(/^1 /);
  });

  it('แสดงวันเวลาตามเขต Asia/Bangkok แม้ค่ามาเป็น UTC', () => {
    // Step 1: 17:30Z = 00:30 ของวันถัดไปในกรุงเทพฯ
    const text = formatDateTime('2026-12-01T17:30:00Z', 'CE');
    expect(text).toContain('00:30');
    expect(text).toMatch(/^2 /);
    // Step 2: ค่าที่มี offset ก็แปลงถูก
    expect(formatDateTime('2026-12-01T09:15:00+07:00', 'BE')).toContain('09:15');
  });

  it('ค่าว่างหรือไม่ถูกต้องแสดง "-"', () => {
    // Step 1: กรณีขอบ
    expect(formatDate(null)).toBe('-');
    expect(formatDate('ไม่ใช่วันที่')).toBe('-');
    expect(formatDateTime(undefined)).toBe('-');
  });

  it('todayIso ใช้วันที่ตามเวลาไทย และ addDays ข้ามเดือน/ปีได้', () => {
    // Step 1: 20:00Z วันที่ 31 = วันที่ 1 ของเดือนถัดไปในไทย
    expect(todayIso(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
});
