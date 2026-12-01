/**
 * ตั้งค่าก่อนรัน Vitest: ล้าง DOM หลังแต่ละเทสต์ (ไม่ใช้ jest-dom เพราะไม่ได้รับอนุมัติ — ใช้ assertion ของ Vitest แทน).
 */
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  // Step 1: ล้าง DOM ที่ render ไว้
  cleanup();
});
