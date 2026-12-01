import { expect, type APIResponse, type Page } from '@playwright/test';

/** ผู้ใช้ในข้อมูลตัวอย่าง (seed). */
export const USERS = {
  reporter: 'u-somchai',
  analyst: 'u-wipa',
  epg: 'u-prasert',
  owner: 'u-kamol',
  admin: 'u-arun',
  pm: 'u-napa',
} as const;

/**
 * อ่านค่า XSRF-TOKEN จาก cookie ของ context.
 * @param page หน้า
 * @returns token
 */
async function xsrf(page: Page): Promise<string> {
  // Step 1: หา cookie
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
}

/**
 * เรียก REST API ด้วย session/cookie เดียวกับเบราว์เซอร์ (ใช้เตรียมข้อมูลเท่านั้น — การตรวจผลทำผ่าน UI).
 * @param page หน้า
 * @param method HTTP method
 * @param path path ใต้ /api/v1
 * @param body body
 * @returns response
 */
export async function api(page: Page, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<APIResponse> {
  // Step 1: ให้แน่ใจว่ามี cookie XSRF
  if (!(await xsrf(page))) {
    await page.request.get('/api/v1/session');
  }
  // Step 2: ส่งคำขอ
  return page.request.fetch(`/api/v1${path}`, {
    method,
    headers: { 'X-XSRF-TOKEN': await xsrf(page), 'Content-Type': 'application/json', 'X-Client-Channel': 'UI' },
    ...(body === undefined ? {} : { data: body }),
  });
}

/**
 * ตั้งผู้กระทำผ่าน API (เร็วกว่า UI ใช้ตอนเตรียมข้อมูล).
 * @param page หน้า
 * @param userId id ผู้ใช้
 */
export async function setActorApi(page: Page, userId: string): Promise<void> {
  // Step 1: PUT /session/actor
  const res = await api(page, 'PUT', '/session/actor', { userId });
  expect(res.ok()).toBeTruthy();
}

/**
 * รีเซ็ตข้อมูลเป็นข้อมูลตัวอย่างก่อนเริ่มเทสต์ แล้วล้างผู้กระทำ.
 * @param page หน้า
 */
export async function resetData(page: Page): Promise<void> {
  // Step 1: ต้องมีผู้กระทำก่อนรีเซ็ต
  await setActorApi(page, USERS.admin);
  const res = await api(page, 'POST', '/seed/reset');
  expect(res.ok()).toBeTruthy();
  await api(page, 'DELETE', '/session/actor');
}

/**
 * เลือก "ทำงานในนามของ" ผ่าน dropdown ที่ส่วนหัว.
 * @param page หน้า
 * @param userId id ผู้ใช้
 */
export async function chooseActor(page: Page, userId: string): Promise<void> {
  // Step 1: เลือกแล้วรอให้ API ตอบ
  const done = page.waitForResponse((r) => r.url().endsWith('/api/v1/session/actor') && r.request().method() === 'PUT');
  await page.getByTestId('actor-select').selectOption(userId);
  await done;
  await expect(page.getByTestId('actor-select')).toHaveValue(userId);
}

/**
 * เปิดแท็บในหน้ารายละเอียด CAR.
 * @param page หน้า
 * @param name ชื่อแท็บ
 */
export async function openTab(page: Page, name: string | RegExp): Promise<void> {
  // Step 1: คลิกแท็บ
  await page.getByRole('tab', { name }).click();
}

/**
 * dialog ที่เปิดอยู่.
 * @param page หน้า
 * @returns locator ของ dialog
 */
export function dialog(page: Page) {
  // Step 1: dialog แบบ modal ที่มองเห็น
  return page.getByRole('dialog');
}

/**
 * กดยืนยันใน dialog แล้วรอให้ dialog ปิด.
 * @param page หน้า
 * @param confirm ข้อความปุ่มยืนยัน
 */
export async function confirmDialog(page: Page, confirm: string | RegExp = 'ยืนยัน'): Promise<void> {
  // Step 1: กดปุ่มยืนยัน
  const d = dialog(page);
  await d.getByRole('button', { name: confirm }).click();
  await expect(d).toBeHidden();
}

/**
 * เปลี่ยนสถานะผ่านแผง "ขั้นตอนถัดไป".
 * @param page หน้า
 * @param target สถานะเป้าหมาย (เช่น SUBMITTED)
 * @param reason เหตุผล (ถ้าต้องใช้)
 */
export async function transition(page: Page, target: string, reason?: string): Promise<void> {
  // Step 1: กดปุ่มของสถานะเป้าหมาย
  await page.getByTestId(`transition-${target}`).getByRole('button').click();
  const d = dialog(page);
  await expect(d).toBeVisible();
  if (reason && (await d.getByLabel('เหตุผล').count()) > 0) {
    await d.getByLabel('เหตุผล').fill(reason);
  }
  // Step 2: ยืนยันแล้วรอ toast สำเร็จ
  await d.getByRole('button', { name: 'ยืนยัน' }).click();
  await expect(d).toBeHidden();
}

/**
 * รอข้อความ toast.
 * @param page หน้า
 * @param text ข้อความ
 */
export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  // Step 1: toast อยู่ใน aria-live region
  await expect(page.locator('.toast').filter({ hasText: text }).first()).toBeVisible();
}

/**
 * อ่านสถานะที่แสดงใน badge ส่วนหัวหน้ารายละเอียด.
 * @param page หน้า
 * @param label ป้ายสถานะภาษาไทย
 */
export async function expectStatus(page: Page, label: string): Promise<void> {
  // Step 1: badge ในส่วนหัว
  await expect(page.locator('.page-head .badge')).toContainText(label);
}
