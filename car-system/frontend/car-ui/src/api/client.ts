import { networkError, toApiError, type ProblemDetail } from './errors';

/** cookie และ header ของ CSRF (Spring Security cookie-to-header). */
export const CSRF_COOKIE = 'XSRF-TOKEN';
export const CSRF_HEADER = 'X-XSRF-TOKEN';
/** ระบุช่องทาง UI ให้ audit log. */
export const CHANNEL_HEADER = 'X-Client-Channel';

const BASE = '/api/v1';
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * อ่านค่า cookie ตามชื่อ.
 * @param name ชื่อ cookie
 * @param cookieString สตริง cookie (ค่าเริ่มต้น document.cookie)
 * @returns ค่า หรือ null
 */
export function readCookie(name: string, cookieString: string = document.cookie): string | null {
  // Step 1: แยกเป็นคู่ name=value
  for (const part of cookieString.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    // Step 2: ถอดรหัสค่าเมื่อชื่อตรง
    if (k === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

/** ตัวเลือกคำขอ. */
export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  cache?: RequestCache;
}

/**
 * สร้าง URL พร้อม query string (ข้ามค่าว่าง).
 * @param path path ภายใต้ /api/v1
 * @param query พารามิเตอร์
 * @returns URL
 */
export function buildUrl(path: string, query?: RequestOptions['query']): string {
  // Step 1: รวมพารามิเตอร์ที่มีค่า
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') {
      params.set(k, String(v));
    }
  }
  // Step 2: ต่อ query
  const qs = params.toString();
  return `${BASE}${path}${qs ? `?${qs}` : ''}`;
}

/**
 * อ่าน body เป็น JSON อย่างปลอดภัย.
 * @param res คำตอบ
 * @returns ข้อมูล หรือ null
 */
async function readJson(res: Response): Promise<unknown> {
  // Step 1: ไม่มีเนื้อหา
  const text = await res.text();
  if (!text) {
    return null;
  }
  // Step 2: แปลง JSON (ถ้าแปลงไม่ได้คืน null)
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * ส่งคำขอไปยัง backend: แนบ CSRF token และช่องทาง, แปลง ProblemDetail เป็น ApiError.
 * @param path path ภายใต้ /api/v1
 * @param options ตัวเลือก
 * @returns ข้อมูลที่ backend ตอบ
 * @throws ApiError เมื่อไม่สำเร็จ
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  // Step 1: เตรียม header
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json', [CHANNEL_HEADER]: 'UI' };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (UNSAFE.has(method)) {
    const token = readCookie(CSRF_COOKIE);
    if (token) {
      headers[CSRF_HEADER] = token;
    }
  }
  // Step 2: ส่งคำขอ (credentials same-origin เพื่อส่ง session cookie)
  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'same-origin',
      cache: options.cache,
      body: options.body === undefined ? null : JSON.stringify(options.body),
      signal: options.signal ?? null,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      throw e;
    }
    throw networkError();
  }
  // Step 3: แปลงผล
  const data = await readJson(res);
  if (!res.ok) {
    throw toApiError(res.status, (data ?? null));
  }
  return data as T;
}

/**
 * ดาวน์โหลดไฟล์จาก API (เช่น CSV) ผ่าน fetch แล้วบันทึกด้วยลิงก์ชั่วคราว.
 * @param path path ภายใต้ /api/v1
 * @param query พารามิเตอร์
 * @param fallbackName ชื่อไฟล์ถ้า server ไม่ระบุ
 */
export async function download(path: string, query: RequestOptions['query'], fallbackName: string): Promise<void> {
  // Step 1: ขอไฟล์
  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), { credentials: 'same-origin', headers: { [CHANNEL_HEADER]: 'UI' } });
  } catch {
    throw networkError();
  }
  if (!res.ok) {
    throw toApiError(res.status, (await readJson(res)) as ProblemDetail | null);
  }
  // Step 2: หาชื่อไฟล์จาก Content-Disposition
  const cd = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^";]+)"?/.exec(cd);
  const name = match?.[1] ?? fallbackName;
  // Step 3: สร้าง object URL แล้วคลิกลิงก์
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
