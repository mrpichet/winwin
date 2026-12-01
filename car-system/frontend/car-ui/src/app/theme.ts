/** โหมดสีที่ผู้ใช้เลือก. */
export type ThemeMode = 'system' | 'light' | 'dark';

const KEY = 'car.theme';

/**
 * อ่านโหมดสีที่บันทึกไว้.
 * @returns โหมดสี
 */
export function loadTheme(): ThemeMode {
  // Step 1: อ่านจาก localStorage (อาจถูกปิดในบางเบราว์เซอร์)
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/**
 * ใช้และบันทึกโหมดสี (ตั้ง data-theme บน &lt;html&gt;).
 * @param mode โหมดสี
 */
export function applyTheme(mode: ThemeMode): void {
  // Step 1: ตั้ง attribute (system = ลบ attribute ให้ CSS ใช้ prefers-color-scheme)
  if (mode === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', mode);
  }
  // Step 2: บันทึก
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // ไม่บันทึกได้ก็ไม่เป็นไร
  }
}
