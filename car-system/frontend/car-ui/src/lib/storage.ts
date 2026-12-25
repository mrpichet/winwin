/**
 * ตัวช่วยอ่าน/เขียน localStorage อย่างปลอดภัย (ป้องกัน error ในโหมด private หรือ quota เต็ม).
 */

export function readStorageString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function removeStorageKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readStorageJson(key: string): unknown {
  const raw = readStorageString(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function writeStorageJson(key: string, value: unknown): void {
  writeStorageString(key, JSON.stringify(value));
}
