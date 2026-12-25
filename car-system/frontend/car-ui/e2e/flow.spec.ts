import { expect, test, type Page } from '@playwright/test';
import { resetData } from './helpers';

/*
 * E2E ของ CAR Flow ปัจจุบัน (ขั้นตอนที่ 0, 1.1–1.4, 2) บนเบราว์เซอร์จริงต่อ backend จริง.
 */

test.beforeEach(async ({ page }) => {
  await resetData(page);
});

async function clickNextAndExpect(page: Page, nextStepNum: number): Promise<void> {
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId(`step${String(nextStepNum)}`)).toBeVisible();
}

async function fillEmptyCategoriesIfAny(page: Page): Promise<void> {
  const catInputs = page.locator('input[data-testid^="p-category-"]');
  const count = await catInputs.count();
  for (let i = 0; i < count; i++) {
    const val = await catInputs.nth(i).inputValue();
    if (!val.trim()) {
      await catInputs.nth(i).fill('Environment');
    }
  }
}

test('Project CAR ครบวงจร: ขั้น 0 → 1.1 → 1.2 → 1.3 (ตรวจ FMEA S/O/E + Pareto XX/XX) → 1.4 → 2 (FMEA อัตโนมัติ + ConfirmDialog)', async ({
  page,
}) => {
  // ขั้นตอนที่ 0 (Initial CAR): เลือก Problem Collection และตรวจ validation ก่อนกรอก
  await page.goto('/flows/new?category=project');
  await expect(page.getByTestId('step1')).toBeVisible();
  await page.getByTestId('problem-type-PROBLEM_COLLECTION').check();
  await expect(page.getByTestId('technique-FMEA')).toHaveCount(0);
  await expect(page.getByTestId('technique-mandatory-fmea')).toContainText('FMEA (ระบบเลือกให้อัตโนมัติ)');

  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('step1').getByText('กรุณากรอกชื่อ CAR')).toBeVisible();

  // กรอกข้อมูลขั้น 0 แล้วเลือก Pareto เพิ่มเติม
  await page.getByTestId('flow-title').fill('E2E Project CAR: ลดข้อบกพร่องโครงการ Alpha');
  await page.getByTestId('flow-product').fill('Core Banking');
  await page.getByTestId('project-select').selectOption('PRJ-ALPHA');
  await page.getByTestId('process-select').selectOption('WIP-SE');
  await page.getByTestId('technique-PARETO').check();
  await clickNextAndExpect(page, 2);

  // ขั้นตอนที่ 1.1 (รวบรวมปัญหา): ตรวจคอลัมน์ No., ป้าย Manual, และ Metric Value ทศนิยม 3 ตำแหน่ง
  await expect(page.getByTestId('problem-table')).toBeVisible();
  await expect(page.getByTestId('col-id')).toContainText('No.');
  await expect(page.getByTestId('p-source-0')).toContainText('Manual');
  await fillEmptyCategoriesIfAny(page);
  const firstMetric = page.getByTestId('p-metricValue-0');
  await firstMetric.fill('2.5');
  await firstMetric.blur();
  await expect(firstMetric).toHaveValue('2.500');
  await clickNextAndExpect(page, 3);

  // ขั้นตอนที่ 1.2 (จัดกลุ่มปัญหา): ระบบจัดกลุ่มอัตโนมัติตาม Category
  await expect(page.getByTestId('unassigned')).toContainText('จัดกลุ่มครบทุกปัญหาแล้ว');
  await clickNextAndExpect(page, 4);

  // ขั้นตอนที่ 1.3 (คำนวณและวิเคราะห์): FMEA แสดงลำดับแรกเสมอ, CAR Information ย่อ/ขยายได้
  await expect(page.getByTestId('fmea-auto-bar')).toBeVisible();
  await page.getByTestId('car-info-approved-by').fill('สมชาย ผู้อนุมัติ');
  await page.getByTestId('car-info-approved-date').fill('2026-12-25');
  await page.getByTestId('car-info-toggle').click();
  await expect(page.getByTestId('car-info-body')).toHaveCount(0);
  await page.getByTestId('car-info-toggle').click();
  await expect(page.getByTestId('car-info-approved-by')).toHaveValue('สมชาย ผู้อนุมัติ');

  // กดขั้นตอนต่อไปโดยยังไม่กรอก S/E ใน FMEA → ต้องถูกบล็อกพร้อมแจ้งเตือน
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('fmea-soe-error')).toBeVisible();
  await expect(page.getByTestId('step4')).toBeVisible();

  // กรอก S และ E ให้ครบทุกแถวใน FMEA
  const sSelects = page.locator('select[data-testid^="fmea-s-"]');
  const dSelects = page.locator('select[data-testid^="fmea-d-"]');
  const rowCount = await sSelects.count();
  expect(rowCount).toBeGreaterThan(0);
  for (let i = 0; i < rowCount; i++) {
    await sSelects.nth(i).selectOption('8');
    await dSelects.nth(i).selectOption('5');
  }

  // กดคำนวณ, ปรับเกณฑ์ Pareto 80/20 → 60/40 และเลือก Pareto เป็นผลลัพธ์หลักเพื่อไปขั้น 1.4
  await page.getByTestId('step4-calculate').click();
  await page.getByTestId('pareto-threshold-input').fill('60');
  await expect(page.getByTestId('pareto-ratio-display')).toHaveText('60/40');
  await page.getByTestId('choose-primary-PARETO').check();
  await clickNextAndExpect(page, 5);

  // ขั้นตอนที่ 1.4 (เลือกปัญหาที่จะแก้) → ไปขั้นตอนที่ 2
  await clickNextAndExpect(page, 6);

  // ขั้นตอนที่ 2 (วิเคราะห์สาเหตุของปัญหาและนำเสนอวิธีแก้): FMEA เปิดอัตโนมัติทันทีโดยไม่ต้องติ๊กเลือก
  await expect(page.getByTestId('rc-method-FMEA')).toHaveCount(0);
  await expect(page.getByTestId('rc-mandatory-fmea')).toContainText('FMEA (ระบบเลือกให้อัตโนมัติ)');
  await expect(page.getByTestId('rc-output-FMEA')).toBeVisible();
  await expect(page.getByTestId('fmea-step4-sync-badge')).toBeVisible();

  // เปิด Fishbone เพิ่มเติม → เพิ่มสาเหตุย่อย → ทดสอบ ConfirmDialog ตอนลบก้างหลักที่มีสาเหตุย่อย
  await page.getByTestId('rc-method-FISHBONE').check();
  await page.getByTestId('rc-tab-FISHBONE').click();
  const firstAddCause = page.locator('button[data-testid^="fishbone-add-"][data-testid$="-MAN"]').first();
  await firstAddCause.click();
  const firstDelBranch = page.locator('button[data-testid^="fishbone-del-branch-"][data-testid$="-branch-MAN"]').first();
  await firstDelBranch.click();
  const confirmModal = page.getByRole('dialog');
  await expect(confirmModal).toBeVisible();
  await expect(confirmModal).toContainText('ยืนยันการลบก้างหลัก');
  await confirmModal.getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(confirmModal).toBeHidden();

  // สร้าง Action Proposal AP#01 และกดขั้นตอนต่อไป
  await page.getByTestId('fishbone-summary-add-ap-0').click();
  await expect(page.getByTestId('fishbone-summary-ap-link-0-AP#01')).toBeVisible();
  await page.getByTestId('step-next').click();
});

test('ข้ามขั้นตอนที่ 1.4 อัตโนมัติเมื่อไม่เลือก 3 เทคนิคเสริมในขั้น 1.3 และแสดง Status Badge บนรายการ CAR', async ({
  page,
}) => {
  // สร้าง Project CAR (Problem Collection) โดยไม่เลือกเทคนิคเสริม (ใช้เฉพาะ FMEA อัตโนมัติ)
  await page.goto('/flows/new?category=project');
  await page.getByTestId('problem-type-PROBLEM_COLLECTION').check();
  await page.getByTestId('flow-title').fill('E2E Skip Step 1.4 Test');
  await page.getByTestId('project-select').selectOption('PRJ-ALPHA');
  await page.getByTestId('process-select').selectOption('WIP-PM');
  await clickNextAndExpect(page, 2);

  await fillEmptyCategoriesIfAny(page);
  await clickNextAndExpect(page, 3);
  await expect(page.getByTestId('unassigned')).toContainText('จัดกลุ่มครบทุกปัญหาแล้ว');
  await clickNextAndExpect(page, 4);

  // กรอก S และ E ใน FMEA ให้ครบทุกแถว แล้วกดขั้นตอนต่อไปโดยไม่เลือกเทคนิคเสริม → ข้ามขั้น 1.4 ไปขั้น 2 ทันที
  const sSelects = page.locator('select[data-testid^="fmea-s-"]');
  const dSelects = page.locator('select[data-testid^="fmea-d-"]');
  const rowCount = await sSelects.count();
  expect(rowCount).toBeGreaterThan(0);
  for (let i = 0; i < rowCount; i++) {
    await sSelects.nth(i).selectOption('6');
    await dSelects.nth(i).selectOption('4');
  }
  await clickNextAndExpect(page, 6);
  await expect(page.getByTestId('rc-output-FMEA')).toBeVisible();

  // กลับหน้า CAR Project Database และตรวจ Status Badge
  await page.goto('/flows/project');
  const row = page.locator('article, tr, li, .flow-card, .db-card').filter({ hasText: 'E2E Skip Step 1.4 Test' }).first();
  await expect(row).toContainText('Analyze Root Cause & Propose Action Proposals');
});

test('ตรวจฐานข้อมูล CAR ทั้ง 3 หน้า และเส้นทาง /dashboard ที่ถูกถอดออก', async ({ page }) => {
  await page.goto('/flows/organization');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CAR Organization Database');

  await page.goto('/flows/project');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CAR Project Database');

  await page.goto('/flows/product-service');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CAR Product & Service Database');

  await page.goto('/dashboard');
  await expect(page.getByText(/ไม่พบหน้า|404/i).first()).toBeVisible();
});
