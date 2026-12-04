/** โหมดสีที่ผู้ใช้เลือก. */
export type ThemeMode = 'light' | 'dark';

const KEY = 'car.theme';

/**
 * อ่านโหมดสีที่บันทึกไว้.
 * @returns โหมดสี
 */
export function loadTheme(): ThemeMode {
  // Step 1: อ่านจาก localStorage (อาจถูกปิดในบางเบราว์เซอร์)
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark') return v;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/**
 * ใช้และบันทึกโหมดสี (ตั้ง data-theme บน &lt;html&gt;).
 * @param mode โหมดสี
 */
export function applyTheme(mode: ThemeMode): void {
  // Step 1: ใช้โหมดที่เลือก
  document.documentElement.setAttribute('data-theme', mode);
  // Step 2: บันทึก
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // ไม่บันทึกได้ก็ไม่เป็นไร
  }
}
