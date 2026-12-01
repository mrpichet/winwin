/**
 * คืน URL เฉพาะเมื่อเป็น http/https (ป้องกัน javascript: และ data:).
 * @param value URL ที่ผู้ใช้กรอก
 * @returns URL ที่ปลอดภัย หรือ null
 */
export function safeHref(value: string | null | undefined): string | null {
  // Step 1: ไม่มีค่า
  if (!value) {
    return null;
  }
  // Step 2: แยกวิเคราะห์และตรวจ protocol
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}
