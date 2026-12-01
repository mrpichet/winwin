import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage, kindFromStatus, networkError, toApiError } from './errors';

describe('API errors', () => {
  it('แปลง HTTP status เป็นชนิดข้อผิดพลาด', () => {
    // Step 1: status ที่ backend ใช้
    expect(kindFromStatus(400)).toBe('validation');
    expect(kindFromStatus(403)).toBe('forbidden');
    expect(kindFromStatus(404)).toBe('not-found');
    expect(kindFromStatus(409)).toBe('conflict');
    expect(kindFromStatus(422)).toBe('business-rule');
    expect(kindFromStatus(500)).toBe('server');
    expect(kindFromStatus(502)).toBe('server');
  });

  it('422 ใช้ blockers จาก backend เป็นข้อความ และเก็บ warnings', () => {
    // Step 1: ProblemDetail แบบกติกาธุรกิจ
    const e = toApiError(422, {
      code: 'business-rule',
      detail: 'ไม่ผ่านกติกา',
      blockers: ['ต้องมีหลักฐาน', 'ต้องเลือกปัญหา'],
      warnings: ['ขนาดตัวอย่างน้อย'],
    });
    expect(e).toBeInstanceOf(ApiError);
    expect(e.message).toBe('ต้องมีหลักฐาน / ต้องเลือกปัญหา');
    expect(e.blockers).toHaveLength(2);
    expect(e.warnings).toEqual(['ขนาดตัวอย่างน้อย']);
  });

  it('400 เก็บ field errors และ 409 เก็บ currentVersion', () => {
    // Step 1: validation
    const v = toApiError(400, { detail: 'ข้อมูลไม่ถูกต้อง', errors: [{ field: 'carName', message: 'ต้องระบุชื่อ' }] });
    expect(v.kind).toBe('validation');
    expect(v.fieldErrors[0]?.field).toBe('carName');
    // Step 2: conflict
    const c = toApiError(409, { detail: 'เวอร์ชันไม่ตรง', currentVersion: 7 });
    expect(c.kind).toBe('conflict');
    expect(c.currentVersion).toBe(7);
  });

  it('500 ไม่แสดงรายละเอียดภายในของ server', () => {
    // Step 1: แม้ backend ส่ง detail มาก็ใช้ข้อความทั่วไป
    const e = toApiError(500, { detail: 'NullPointerException at ...' });
    expect(e.message).not.toContain('NullPointer');
    expect(e.message).toContain('ข้อผิดพลาดภายในระบบ');
  });

  it('body ที่ไม่ใช่ ProblemDetail และข้อผิดพลาดเครือข่ายยังได้ข้อความภาษาไทย', () => {
    // Step 1: ไม่มี body
    expect(toApiError(404, null).message).toContain('ไม่พบข้อมูล');
    // Step 2: เครือข่าย
    expect(networkError().kind).toBe('network');
    expect(errorMessage(networkError())).toContain('เชื่อมต่อ');
    // Step 3: error ชนิดอื่น
    expect(errorMessage(new TypeError('x'))).toContain('ข้อผิดพลาด');
  });
});
