import { expect, test } from '@playwright/test';
import { USERS, chooseActor, confirmDialog, dialog, expectStatus, expectToast, openTab, resetData, transition } from './helpers';

test.beforeEach(async ({ page }) => {
  // Step 1: เริ่มจากข้อมูลตัวอย่างทุกครั้ง
  await resetData(page);
});

test('ปุ่มที่ทำไม่ได้แสดงเหตุผลจาก backend: ยังไม่เลือกผู้ใช้ / ผิดบทบาท / CAR ปิดแล้ว', async ({ page }) => {
  // Step 1: ยังไม่เลือกผู้ใช้ — ทุกปุ่มเปลี่ยนสถานะถูกบล็อกพร้อมเหตุผล
  await page.goto('/cars/car-0001');
  const start = page.getByTestId('transition-ANALYZING').getByRole('button');
  await expect(start).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('transition-ANALYZING')).toContainText('ทำงานในนามของ');

  // Step 2: ผู้รายงานไม่มีสิทธิ์อนุมัติการคัดเลือกปัญหาของ CAR ที่ส่งแล้ว
  await page.goto('/cars/car-0009');
  await chooseActor(page, USERS.reporter);
  const approve = page.getByRole('button', { name: 'อนุมัติการคัดเลือก' });
  await expect(approve).toHaveAttribute('aria-disabled', 'true');
  await approve.click({ force: true });
  await expect(dialog(page)).toBeHidden();

  // Step 3: CAR ที่ปิดแล้ว (car-0003) แก้ไขไม่ได้
  await page.goto('/cars/car-0003?tab=info');
  await expect(page.getByRole('button', { name: 'บันทึกข้อมูลทั่วไป' })).toHaveAttribute('aria-disabled', 'true');

  // Step 4: CAR ปิดแล้วพ้นช่วงติดตาม (car-0011) — บันทึกการเกิดซ้ำถูกบล็อกพร้อมเหตุผล
  await page.goto('/cars/car-0011?tab=history');
  await expect(page.getByText(/พ้นช่วงติดตามแล้ว/).first()).toBeVisible();
});

test('ผลประสิทธิผลไม่ผ่าน → ปิด CAR ไม่ได้ → ย้อนกลับวิเคราะห์ในรอบใหม่และเก็บรอบเดิม', async ({ page }) => {
  // Step 1: ผู้ทบทวนตัดสิน "ไม่ผ่าน" สำหรับ CAR-2026-0010
  await page.goto('/cars/car-0010?tab=actions');
  await chooseActor(page, USERS.epg);
  await page.getByRole('button', { name: 'ทบทวน: ไม่ผ่าน' }).click();
  await expect(dialog(page)).toContainText('รอบใหม่');
  await dialog(page).getByLabel('ความเห็น').fill('ยังไม่ถึงเป้าหมายในบางโครงการ');
  await confirmDialog(page);

  // Step 2: ปุ่มปิด CAR ถูกบล็อกพร้อมเหตุผล แล้วย้อนกลับไปวิเคราะห์ใหม่
  await expect(page.getByTestId('transition-CLOSED').getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  await transition(page, 'ANALYZING', 'ผลประสิทธิผลไม่ผ่าน ต้องวิเคราะห์สาเหตุใหม่');

  // Step 3: CAR กลับไปวิเคราะห์ในรอบที่ 2
  await expectStatus(page, 'กำลังวิเคราะห์');
  await expect(page.locator('.page-head')).toContainText('รอบที่ 2');
  await openTab(page, 'ประวัติ');
  await expect(page.locator('.round-list li')).toHaveCount(2);
  await expect(page.locator('.round-list li').first()).toContainText('ปิดแล้ว');
});

test('แก้ไขพร้อมกันจากสองแท็บ → แท็บที่ช้ากว่าได้ 409 และแถบให้โหลดข้อมูลล่าสุด', async ({ page, context }) => {
  // Step 1: เปิด CAR ร่างเดียวกันสองแท็บ (session เดียวกัน)
  await page.goto('/cars/car-0008?tab=info');
  await chooseActor(page, USERS.analyst);
  const other = await context.newPage();
  await other.goto('/cars/car-0008?tab=info');
  await expect(other.getByLabel('ชื่อ CAR')).toBeVisible();

  // Step 2: แท็บแรกบันทึกก่อน
  await page.getByLabel('ชื่อ CAR').fill('ชื่อจากแท็บแรก');
  await page.getByRole('button', { name: 'บันทึกข้อมูลทั่วไป' }).click();
  await expectToast(page, 'บันทึกข้อมูลทั่วไปแล้ว');

  // Step 3: แท็บสองบันทึกด้วย version เก่า → 409
  await other.getByLabel('ชื่อ CAR').fill('ชื่อจากแท็บสอง');
  await other.getByRole('button', { name: 'บันทึกข้อมูลทั่วไป' }).click();
  await expect(other.getByTestId('conflict-banner')).toBeVisible();
  await other.getByRole('button', { name: 'โหลดข้อมูลล่าสุด' }).click();
  await expect(other.getByTestId('conflict-banner')).toBeHidden();
  await expect(other.getByLabel('ชื่อ CAR')).toHaveValue('ชื่อจากแท็บแรก');
});

test('สลับผู้ใช้ "ทำงานในนามของ": งานของฉันและสิทธิ์อนุมัติเปลี่ยนตามบทบาท', async ({ page }) => {
  // Step 1: ผู้รับผิดชอบมาตรการเห็นงานของตัวเอง
  await page.goto('/my-actions');
  await chooseActor(page, USERS.owner);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('กมล ทำจริง');
  await expect(page.getByTestId('my-actions-table').locator('tbody tr').first()).toBeVisible();

  // Step 2: ผู้รายงานไม่มีสิทธิ์ตัดสินในหน้ารออนุมัติ
  await page.goto('/approvals');
  await chooseActor(page, USERS.reporter);
  const first = page.getByTestId('approval-list').getByRole('button', { name: /อนุมัติ|ผ่าน|ยืนยัน/ }).first();
  await expect(first).toHaveAttribute('aria-disabled', 'true');

  // Step 3: สลับเป็น EPG แล้วอย่างน้อยหนึ่งรายการตัดสินได้
  await chooseActor(page, USERS.epg);
  await expect(
    page.getByTestId('approval-list').locator('button.btn-primary:not([aria-disabled="true"])').first(),
  ).toBeVisible();
});

test('รีเซ็ตข้อมูลตัวอย่าง: ต้องยืนยันก่อน และข้อมูลที่สร้างใหม่หายไป', async ({ page }) => {
  // Step 1: สร้าง CAR เพิ่มผ่านฟอร์ม
  await page.goto('/cars/new');
  await chooseActor(page, USERS.admin);
  await page.getByLabel('ชื่อ CAR').fill('E2E: CAR ที่จะหายหลังรีเซ็ต');
  await page.getByLabel('ระดับ CAR').selectOption('ORGANIZATION');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'ถัดไป' }).click();
  await page.getByRole('button', { name: 'บันทึกเป็นร่าง' }).click();
  await expect(page).toHaveURL(/\/cars\/[^/]+\?tab=select$/);

  // Step 2: กดรีเซ็ต → ยกเลิกได้ → ยืนยัน
  await page.goto('/settings');
  await page.getByTestId('reset-seed').click();
  await dialog(page).getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(dialog(page)).toBeHidden();
  await page.getByTestId('reset-seed').click();
  await confirmDialog(page, 'รีเซ็ต');
  await expectToast(page, 'ไฟล์สำรอง');

  // Step 3: รายการ CAR ไม่มี CAR ที่สร้างไว้
  await page.goto('/cars?q=' + encodeURIComponent('หายหลังรีเซ็ต'));
  await expect(page.getByText('หายหลังรีเซ็ต')).toHaveCount(0);
});
