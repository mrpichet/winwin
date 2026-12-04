import { expect, test, type Page } from '@playwright/test';
import { USERS, chooseActor, resetData } from './helpers';

/*
 * E2E ของ CAR Flow (Organization / Project CAR, 9 ขั้น).
 * ใช้ data-testid หรือ role locator เท่านั้น; เตรียมข้อมูลด้วย seed (resetData) และทำทุกขั้นผ่าน UI.
 */

test.beforeEach(async ({ page }) => {
  // Step 1: เริ่มจากข้อมูลตัวอย่างทุกครั้ง
  await resetData(page);
});

/**
 * กด "บันทึกและไปขั้นถัดไป" แล้วรอให้ขั้นถัดไปแสดง.
 * @param page หน้า
 * @param next ขั้นถัดไป
 */
async function saveAndExpect(page: Page, next: number): Promise<void> {
  // Step 1: กดปุ่มหลักแล้วรอขั้นใหม่
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId(`step${String(next)}`)).toBeVisible();
}

/**
 * กดปุ่มหลักแล้วคาดว่าถูกบล็อก (ยังอยู่ขั้นเดิมและมีข้อความผิดพลาด).
 * @param page หน้า
 * @param step ขั้นปัจจุบัน
 * @param message ข้อความที่ควรเห็น
 */
async function expectBlocked(page: Page, step: number, message: string | RegExp): Promise<void> {
  // Step 1: กดแล้วยังอยู่ขั้นเดิม
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId(`step${String(step)}`)).toBeVisible();
  await expect(page.getByTestId(`step${String(step)}`).getByText(message).first()).toBeVisible();
}

/**
 * ลำดับคอลัมน์ของตารางปัญหาที่แสดงอยู่.
 * @param page หน้า
 * @returns รหัสคอลัมน์ตามลำดับ
 */
async function columnOrder(page: Page): Promise<string[]> {
  // Step 1: อ่าน data-testid ของหัวคอลัมน์
  const ids = await page.getByTestId('problem-table').locator('thead th[data-testid]').evaluateAll((ths) => ths.map((th) => th.getAttribute('data-testid') ?? ''));
  return ids.map((id) => id.replace(/^col-/, ''));
}

/**
 * ขั้นที่ 3 แบบเร็ว: ให้ระบบเสนอ แล้วยืนยัน.
 * @param page หน้า
 */
async function quickGrouping(page: Page): Promise<void> {
  // Step 1: เสนอ → ยืนยัน
  await page.getByTestId('suggest-groups').click();
  await expect(page.getByTestId('unassigned')).toContainText('จัดกลุ่มครบทุกปัญหาแล้ว');
  await saveAndExpect(page, 4);
}

test('Project CAR: ครบ 9 ขั้น พร้อมการตรวจข้อมูล ลากคอลัมน์ จัดกลุ่ม แก้ไข/Reset สาเหตุทั้ง 3 วิธี', async ({ page }) => {
  // Step 1: ขั้นที่ 1 — ไม่กรอกอะไรเลยถูกบล็อก
  await page.goto('/flows/new');
  await chooseActor(page, USERS.analyst);
  await expect(page.getByTestId('step1')).toBeVisible();
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('step1').getByText('กรุณากรอกชื่อ CAR')).toBeVisible();
  await expect(page.getByTestId('step1').getByText('Project CAR ต้องเลือกโครงการ 1 โครงการพอดี')).toBeVisible();
  await page.getByTestId('flow-title').fill('ลดปัญหาโครงการ Alpha');
  await page.getByTestId('level-project').check();
  await page.getByTestId('project-select').selectOption('PRJ-ALPHA');
  await page.getByTestId('technique-PARETO').check();
  await saveAndExpect(page, 2);
  await expect(page.getByTestId('flow-meta')).toContainText('PRJ-ALPHA');

  // Step 2: ตารางปัญหา — แถวที่หมวดว่างถูกบล็อก, ลากคอลัมน์, ใช้ปุ่มแป้นพิมพ์ย้ายคอลัมน์
  const rows = page.getByTestId('problem-table').locator('tbody tr');
  await expect(rows).toHaveCount(7);
  await expectBlocked(page, 2, 'กรุณากรอกหมวด');
  const emptyCategory = page.getByTestId('problem-table').locator('input[data-testid^="p-category-"][aria-invalid="true"]');
  await emptyCategory.fill('Environment');
  expect(await columnOrder(page)).toEqual(['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight']);
  await page.getByTestId('col-frequency').dragTo(page.getByTestId('col-name'));
  expect(await columnOrder(page)).toEqual(['id', 'frequency', 'name', 'category', 'projectCode', 'description', 'weight']);
  await page.getByRole('button', { name: 'ย้ายคอลัมน์ รหัส ไปทางขวา' }).click();
  expect(await columnOrder(page)).toEqual(['frequency', 'id', 'name', 'category', 'projectCode', 'description', 'weight']);
  await saveAndExpect(page, 3);
  // ลำดับคอลัมน์ถูกบันทึก: กลับไปขั้นที่ 2 ยังเป็นลำดับเดิม
  await page.getByTestId('step-2').click();
  await expect(page.getByTestId('step2')).toBeVisible();
  expect(await columnOrder(page)).toEqual(['frequency', 'id', 'name', 'category', 'projectCode', 'description', 'weight']);
  await page.getByTestId('step-3').click();

  // Step 3: จัดกลุ่ม — ยังไม่จัดถูกบล็อก, ระบบเสนอ, นำออกทีละรายการ, เลือกทั้งหมดไปกลุ่มใหม่, ตั้งชื่อ
  await expect(page.getByTestId('step3')).toBeVisible();
  await expectBlocked(page, 3, 'ต้องจัดกลุ่มอย่างน้อย 1 กลุ่ม');
  await page.getByTestId('suggest-groups').click();
  await expect(page.getByTestId('unassigned')).toContainText('จัดกลุ่มครบทุกปัญหาแล้ว');
  const firstGroup = page.getByTestId('group-board').locator('.group-card').first();
  await firstGroup.getByRole('button', { name: /^นำ .* ออกจากกลุ่ม/ }).first().click();
  await expect(page.getByTestId('unassigned')).toContainText('ยังไม่ได้จัดกลุ่ม (1)');
  await expectBlocked(page, 3, 'ยังมีปัญหาที่ไม่ได้จัดกลุ่ม 1 รายการ');
  // จัดทีละรายการ (one by one) กลับเข้ากลุ่มเดิม
  const assignSelect = page.getByTestId('unassigned').locator('select[data-testid^="assign-"]').first();
  const firstGroupId = (await firstGroup.getAttribute('data-testid'))?.replace(/^group-/, '') ?? '';
  await assignSelect.selectOption(firstGroupId);
  await expect(page.getByTestId('unassigned')).toContainText('จัดกลุ่มครบทุกปัญหาแล้ว');
  // นำออก 2 รายการแล้วใช้ "เลือกทั้งหมด" ย้ายไปกลุ่มใหม่
  const groupsBefore = await page.getByTestId('group-board').locator('.group-card').count();
  await page.getByTestId('group-board').getByRole('button', { name: /^นำ .* ออกจากกลุ่ม/ }).first().click();
  await page.getByTestId('group-board').getByRole('button', { name: /^นำ .* ออกจากกลุ่ม/ }).first().click();
  await expect(page.getByTestId('unassigned')).toContainText('ยังไม่ได้จัดกลุ่ม (2)');
  await page.getByTestId('select-all').check();
  await page.getByTestId('bulk-target').selectOption('__new__');
  await page.getByTestId('bulk-assign').click();
  await expect(page.getByTestId('unassigned')).toContainText('จัดกลุ่มครบทุกปัญหาแล้ว');
  const cards = page.getByTestId('group-board').locator('.group-card');
  const groupCount = await cards.count();
  expect(groupCount).toBeGreaterThanOrEqual(groupsBefore);
  // ตั้งชื่อหมวดของกลุ่มสุดท้าย และระบบคำนวณความถี่ให้
  await page.getByTestId(`group-name-${String(groupCount - 1)}`).fill('หมวดที่ผู้ใช้ตั้ง');
  await expect(page.getByTestId(`group-freq-${String(groupCount - 1)}`)).toContainText('ความถี่รวม');
  await saveAndExpect(page, 4);

  // Step 4: Pareto — Score, 80/20, vital few
  await expect(page.getByTestId('score-table')).toBeVisible();
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('pareto-result')).toBeVisible();
  await expect(page.getByTestId('pareto-result').locator('[data-vital="true"]').first()).toBeVisible();
  await expect(page.getByTestId('recommendation')).toBeVisible();
  await page.getByTestId('step-continue').click();

  // Step 5: เลือกต่างจากผลวิเคราะห์ต้องมีเหตุผล
  await expect(page.getByTestId('step5')).toBeVisible();
  const options = page.getByTestId('step5').getByRole('checkbox');
  const recommended = page.getByTestId('step5').locator('label', { hasText: 'ตามผลวิเคราะห์' }).getByRole('checkbox');
  await expect(recommended).toBeChecked();
  await options.last().check();
  await expectBlocked(page, 5, 'เลือกต่างจากผลวิเคราะห์ ต้องระบุเหตุผล');
  await page.getByTestId('selection-reason').fill('ลูกค้าร้องเรียนหมวดนี้มากที่สุดในไตรมาสนี้');
  await saveAndExpect(page, 6);

  // Step 6: ทั้ง 3 วิธี — ระบบสร้าง → แก้ไข (กลายเป็นผู้ใช้แก้ไข) → Reset (กลับเป็นของระบบ)
  await expectBlocked(page, 6, 'ต้องมีสาเหตุอย่างน้อย 1 รายการ');
  for (const [method, field] of [
    ['FISHBONE', 'rc-cause-0'],
    ['FIVE_WHYS', 'rc-answer-0'],
    ['FMEA', 'rc-failureMode-0'],
  ] as const) {
    await page.getByTestId('rc-method').selectOption(method);
    await page.getByTestId('rc-generate').click();
    await expect(page.getByTestId('rc-source-0')).toHaveText('ระบบ (กฎ)');
    const original = await page.getByTestId(field).inputValue();
    await page.getByTestId(field).fill('ผู้ใช้แก้ไขข้อความนี้');
    await expect(page.getByTestId('rc-source-0')).toHaveText('ผู้ใช้แก้ไข');
    await page.getByTestId('rc-reset').click();
    await expect(page.getByTestId(field)).toHaveValue(original);
    await expect(page.getByTestId('rc-source-0')).toHaveText('ระบบ (กฎ)');
  }
  // ใช้ Fishbone: เพิ่มรายการเอง 1 รายการ แล้วบันทึก
  await page.getByTestId('rc-method').selectOption('FISHBONE');
  await page.getByTestId('rc-generate').click();
  await expect(page.getByTestId('rc-source-0')).toHaveText('ระบบ (กฎ)');
  await page.getByTestId('rc-add').click();
  const added = (await page.getByTestId('rc-items').locator('li').count()) - 1;
  await expect(page.getByTestId(`rc-source-${String(added)}`)).toHaveText('ผู้ใช้เพิ่ม');
  await page.getByTestId(`rc-cause-${String(added)}`).fill('ไม่มีการทบทวนเกณฑ์การยอมรับร่วมกับลูกค้า');
  await saveAndExpect(page, 7);

  // Step 7: ต้องมีทั้ง Occurrence และ Escape
  await page.getByTestId('cause-kind-OCCURRENCE-0').check();
  await expectBlocked(page, 7, 'ต้องยืนยันสาเหตุที่หลุดรอด (Escape/Detection) อย่างน้อย 1 รายการ');
  await page.getByTestId('cause-kind-ESCAPE-1').check();
  await saveAndExpect(page, 8);

  // Step 8: มาตรการหลายรายการ + Action Proposal Summary + ต้องยืนยัน
  await expectBlocked(page, 8, 'กรุณากรอกชื่อมาตรการ');
  const due = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  await page.getByTestId('action-title-0').fill('จัดทำ checklist เกณฑ์การยอมรับ');
  await page.getByTestId('action-details-0').fill('ทำ checklist ให้ลูกค้าลงนามทุก requirement');
  await page.getByTestId('action-owner-0').selectOption(USERS.analyst);
  await page.getByTestId('action-due-0').fill(due);
  await page.getByTestId('step8').locator('[data-testid^="action-cause-0-"]').first().check();
  await page.getByTestId('add-action').click();
  await page.getByTestId('action-title-1').fill('เพิ่มการทบทวนกรณีทดสอบก่อน UAT');
  await page.getByTestId('action-details-1').fill('ผู้ทดสอบอาวุโสทบทวน test case ทุก sprint');
  await page.getByTestId('action-owner-1').selectOption(USERS.owner);
  await page.getByTestId('action-due-1').fill(due);
  await page.getByTestId('step8').locator('[data-testid^="action-cause-1-"]').last().check();
  await expect(page.getByTestId('proposal')).toContainText('จัดทำ checklist เกณฑ์การยอมรับ');
  await expect(page.getByTestId('proposal')).toContainText('เพิ่มการทบทวนกรณีทดสอบก่อน UAT');
  await expectBlocked(page, 8, 'ติ๊กยืนยันชุดมาตรการ');
  await page.getByTestId('actions-confirm').check();
  await saveAndExpect(page, 9);

  // Step 9: ผลก่อน/หลัง พร้อมกราฟ
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('step9').getByText('กรุณากรอกชื่อตัวชี้วัด')).toBeVisible();
  await page.getByTestId('measure-metric-0').fill('จำนวน defect จาก requirement ต่อเดือน');
  await page.getByTestId('measure-before-0').fill('14');
  await page.getByTestId('measure-after-0').fill('4');
  await page.getByTestId('conclusion').fill('ลดลงตามเป้าหมาย');
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('effective-verdict')).toContainText('มาตรการได้ผล');
  await expect(page.getByTestId('effectiveness-result').getByRole('img')).toBeVisible();
  await expect(page.getByTestId('flow-meta')).toContainText('ผ่านแล้ว 9/9 ขั้น');
});

test('Organization CAR แบบหลายโครงการ: ต้องเลือก ≥ 2 โครงการ และการเปลี่ยนเทคนิคเปลี่ยนผลขั้นที่ 4', async ({ page }) => {
  // Step 1: Organization CAR เลือกโครงการเดียวถูกบล็อก
  await page.goto('/flows/new');
  await chooseActor(page, USERS.epg);
  await page.getByTestId('flow-title').fill('ปัญหาร่วมระดับองค์กร Alpha+Beta');
  await page.getByTestId('level-org').check();
  await page.getByTestId('mode-PROJECTS').check();
  await page.getByTestId('project-PRJ-ALPHA').check();
  await expectBlocked(page, 1, 'Organization CAR แบบเลือกโครงการ ต้องเลือกอย่างน้อย 2 โครงการ');
  await page.getByTestId('project-PRJ-BETA').check();
  await saveAndExpect(page, 2);
  await expect(page.getByTestId('flow-meta')).toContainText('ระดับองค์กร');

  // Step 2: ปัญหาจากทั้งสองโครงการ (7 + 5)
  await expect(page.getByTestId('problem-table').locator('tbody tr')).toHaveCount(12);
  await expectBlocked(page, 2, 'กรุณากรอกหมวด');
  await page.getByTestId('problem-table').locator('input[data-testid^="p-category-"][aria-invalid="true"]').fill('Environment');
  await saveAndExpect(page, 3);
  await quickGrouping(page);

  // Step 3: Pareto ก่อน แล้วสลับเป็น Hypothesis — ผลขั้นที่ 4 เปลี่ยนตาม
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('pareto-result')).toBeVisible();
  await expect(page.getByTestId('chi-result')).toHaveCount(0);
  await page.getByTestId('calc-technique-HYPOTHESIS').check();
  await expect(page.getByTestId('alpha')).toHaveValue('0.05');
  await expect(page.getByTestId('pareto-result')).toHaveCount(0);
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('chi-result')).toBeVisible();
  await expect(page.getByTestId('chi-table')).toBeVisible();
  await expect(page.getByTestId('chi-conclusion')).toContainText('H0');
  await expect(page.getByTestId('pareto-result')).toHaveCount(0);
  await expect(page.getByTestId('flow-meta')).toContainText('Hypothesis');
});

test('Organization CAR แบบช่วงวันที่: ตรวจช่วงวันที่ และดึงปัญหาทุกโครงการในช่วงนั้น', async ({ page }) => {
  // Step 1: วันสิ้นสุดก่อนวันเริ่มถูกบล็อก
  await page.goto('/flows/new');
  await chooseActor(page, USERS.epg);
  await page.getByTestId('flow-title').fill('ปัญหาทั้งองค์กร 90 วันล่าสุด');
  await page.getByTestId('level-org').check();
  await page.getByTestId('mode-DATE_RANGE').check();
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  await page.getByTestId('range-from').fill(day(0));
  await page.getByTestId('range-to').fill(day(-90));
  await expectBlocked(page, 1, 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');

  // Step 2: ช่วงที่ถูกต้อง → ปัญหาจากหลายโครงการ
  await page.getByTestId('range-from').fill(day(-90));
  await page.getByTestId('range-to').fill(day(0));
  await saveAndExpect(page, 2);
  await expect(page.getByTestId('flow-meta')).toContainText('ช่วงวันที่');
  const projects = await page
    .getByTestId('problem-table')
    .locator('tbody select')
    .evaluateAll((els) => [...new Set(els.map((e) => (e as HTMLSelectElement).value))]);
  expect(projects.length).toBeGreaterThanOrEqual(2);
});

test('Hypothesis: ข้อมูลน้อยแสดงคำเตือนค่าคาดหวัง < 5', async ({ page }) => {
  // Step 1: Project CAR ของ PRJ-GAMMA (ความถี่น้อย) ใช้ Hypothesis
  await page.goto('/flows/new');
  await chooseActor(page, USERS.pm);
  await page.getByTestId('flow-title').fill('ทดสอบสมมติฐาน Gamma');
  await page.getByTestId('level-project').check();
  await page.getByTestId('project-select').selectOption('PRJ-GAMMA');
  await page.getByTestId('technique-HYPOTHESIS').check();
  await saveAndExpect(page, 2);
  await saveAndExpect(page, 3);
  await quickGrouping(page);

  // Step 2: คำนวณ → คำเตือน
  await page.getByTestId('step-next').click();
  await expect(page.getByTestId('chi-result')).toBeVisible();
  await expect(page.getByTestId('chi-warnings')).toContainText('น้อยกว่า 5');
});

test('ข้ามขั้นไม่ได้: ขั้นที่ยังไม่ถึงกดไม่ได้', async ({ page }) => {
  // Step 1: สร้าง flow แล้วดูแถบขั้นตอน
  await page.goto('/flows/new');
  await chooseActor(page, USERS.analyst);
  await page.getByTestId('flow-title').fill('ทดสอบข้ามขั้น');
  await page.getByTestId('project-select').selectOption('PRJ-BETA');
  await saveAndExpect(page, 2);
  await expect(page.getByTestId('step-3')).toBeDisabled();
  await expect(page.getByTestId('step-9')).toBeDisabled();
  // Step 2: เปิด URL ขั้นที่ 6 ตรง ๆ → แสดงขั้นที่ทำได้ล่าสุด (2)
  await page.goto(`${new URL(page.url()).pathname}?step=6`);
  await expect(page.getByTestId('step2')).toBeVisible();
});

test('Dashboard ถูกถอดออก: /dashboard ไม่มีหน้า และไม่มีเมนู', async ({ page }) => {
  // Step 1: เปิดเส้นทางเดิม
  await page.goto('/dashboard');
  await expect(page.getByText('ไม่พบหน้าที่ต้องการ')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: /แดชบอร์ด|Dashboard/ })).toHaveCount(0);
  // Step 2: หน้าแรกพาไปรายการ CAR
  await page.goto('/');
  await expect(page).toHaveURL(/\/cars$/);
});
