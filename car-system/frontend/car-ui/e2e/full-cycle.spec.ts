import { expect, test } from '@playwright/test';
import { USERS, chooseActor, confirmDialog, dialog, expectStatus, expectToast, openTab, resetData, transition } from './helpers';

test.beforeEach(async ({ page }) => {
  // Step 1: เริ่มจากข้อมูลตัวอย่างทุกครั้ง
  await resetData(page);
});

test('วงจรเต็ม: สร้าง CAR → คัดเลือกปัญหา → วิเคราะห์ → มาตรการ → ตรวจประสิทธิผล → ปิด (ผ่าน UI ทั้งหมด)', async ({ page }) => {
  // Step 1: ผู้รายงานสร้าง CAR ผ่านฟอร์มแบบขั้นตอน
  await page.goto('/cars/new');
  await chooseActor(page, USERS.reporter);
  await page.getByLabel('ชื่อ CAR').fill('E2E: defect หลุดไปถึงลูกค้าเพิ่มขึ้นใน Q3');
  await page.getByLabel('ระดับ CAR').selectOption('PROJECT');
  await page.getByRole('combobox', { name: /^โครงการ/ }).selectOption('PRJ-ALPHA');
  await page.getByLabel('เจ้าของ CAR (CAR Owner)').selectOption(USERS.analyst);
  await page.getByRole('button', { name: 'ถัดไป' }).click();
  await page.getByLabel('คำอธิบายปัญหา (Problem statement)').fill('defect ที่ลูกค้าพบเพิ่มจาก 4 เป็น 10 ต่อเดือน');
  await page.getByRole('button', { name: 'ถัดไป' }).click();
  await page.getByRole('button', { name: 'ถัดไป' }).click();
  await page.getByRole('button', { name: 'บันทึกเป็นร่าง' }).click();
  await expect(page).toHaveURL(/\/cars\/[^/]+\?tab=select$/);
  await expectStatus(page, 'ร่าง');

  // Step 2: ผู้วิเคราะห์เพิ่มปัญหาที่เสนอ เลือกปัญหา และแนบหลักฐาน
  await chooseActor(page, USERS.analyst);
  for (const [cat, freq] of [
    ['ไม่มี unit test', '20'],
    ['requirement ไม่ชัด', '8'],
  ] as const) {
    await page.getByRole('button', { name: '+ เพิ่มปัญหา' }).click();
    await dialog(page).getByLabel('หมวดปัญหา').fill(cat);
    await dialog(page).getByLabel('ความถี่').fill(freq);
    await confirmDialog(page, 'บันทึก');
  }
  await expect(page.getByTestId('candidate-table').locator('tbody tr')).toHaveCount(2);
  await expect(page.getByTestId('pareto-table')).toContainText('71.43');
  await page.getByRole('checkbox', { name: /ไม่มี unit test/ }).check();
  await page.getByLabel('สรุปการตัดสินใจ (Decision summary)').fill('เลือก "ไม่มี unit test" เพราะเป็น 71% ของ defect');
  await page.getByLabel('เหตุผล (Rationale)').fill('ความถี่สูงสุดและกระทบลูกค้าโดยตรง');
  await page.getByRole('button', { name: 'บันทึกการคัดเลือก' }).click();
  await expectToast(page, 'บันทึกการคัดเลือกปัญหาแล้ว');
  await openTab(page, 'ข้อมูลทั่วไป');
  await page.getByRole('button', { name: '+ เพิ่มหลักฐาน' }).click();
  await dialog(page).getByLabel('ชื่อหลักฐาน').fill('รายงาน defect Q3');
  await dialog(page).getByLabel('ลิงก์ (http/https)').fill('https://example.com/defect-q3');
  await confirmDialog(page, 'บันทึก');
  await transition(page, 'SUBMITTED');
  await expectStatus(page, 'ส่งแล้ว');

  // Step 3: PM อนุมัติการคัดเลือกปัญหา (CAR ระดับโครงการ)
  await chooseActor(page, USERS.pm);
  await openTab(page, /คัดเลือกปัญหา/);
  await page.getByRole('button', { name: 'อนุมัติการคัดเลือก' }).click();
  await confirmDialog(page, 'อนุมัติ');
  await expect(page.locator('.tag-success').filter({ hasText: 'อนุมัติแล้ว' })).toBeVisible();

  // Step 4: EPG คัดกรองและเริ่มวิเคราะห์
  await chooseActor(page, USERS.epg);
  await transition(page, 'TRIAGED');
  await transition(page, 'ANALYZING');
  await expectStatus(page, 'กำลังวิเคราะห์');

  // Step 5: ผู้วิเคราะห์บันทึก Pareto เพิ่มสาเหตุ แนบหลักฐาน และขอยืนยัน
  await chooseActor(page, USERS.analyst);
  await openTab(page, 'วิเคราะห์สาเหตุ');
  await page.getByRole('button', { name: '+ เพิ่มผลวิเคราะห์' }).click();
  await dialog(page).getByLabel('วิธีวิเคราะห์').selectOption('m-pareto');
  await dialog(page).getByLabel('ชื่อผลวิเคราะห์').fill('Pareto defect Q3');
  await confirmDialog(page, 'บันทึก');
  await expect(page.getByTestId('analysis-item')).toHaveCount(1);
  await page.getByRole('button', { name: '+ เพิ่มสาเหตุ' }).click();
  await dialog(page).getByLabel('คำอธิบายสาเหตุ').fill('แผนงานไม่รวมเวลาเขียน unit test');
  await dialog(page).getByRole('checkbox', { name: 'Pareto', exact: true }).check();
  await dialog(page).getByRole('checkbox', { name: 'Pareto defect Q3' }).check();
  await confirmDialog(page, 'บันทึก');
  const cause = page.getByTestId('cause-item').first();
  await cause.getByRole('button', { name: 'แนบหลักฐาน' }).click();
  await dialog(page).getByLabel('ชื่อหลักฐาน').fill('defect log จาก Jira');
  await dialog(page).getByLabel('ลิงก์ (http/https)').fill('https://example.com/defects');
  await dialog(page).getByLabel('เป็นผลของวิธีวิเคราะห์').selectOption('m-pareto');
  await confirmDialog(page, 'บันทึก');
  await cause.getByRole('button', { name: 'ขอยืนยันสาเหตุ' }).click();
  await expectToast(page, 'ส่งขอยืนยันสาเหตุแล้ว');

  // Step 6: ผู้ทบทวนยืนยันสาเหตุ แล้วผู้วิเคราะห์วางแผนมาตรการ
  await chooseActor(page, USERS.epg);
  await page.getByTestId('cause-item').first().getByRole('button', { name: 'ยืนยันสาเหตุ' }).click();
  await dialog(page).getByLabel('ความเห็น').fill('หลักฐานเพียงพอ');
  await confirmDialog(page);
  await transition(page, 'CAUSE_CONFIRMED');
  await chooseActor(page, USERS.analyst);
  await openTab(page, 'มาตรการและประสิทธิผล');
  await page.getByRole('button', { name: '+ เพิ่มมาตรการ' }).click();
  const d = dialog(page);
  await d.getByLabel('ชื่อมาตรการ').fill('เพิ่มเวลา unit test ใน template แผน');
  await d.getByLabel('ผู้รับผิดชอบ').selectOption(USERS.owner);
  await d.getByLabel('กำหนดเสร็จ').fill('2027-01-31');
  await d.getByLabel('KPI: ชื่อตัวชี้วัด').fill('defect escape ต่อเดือน');
  await d.getByLabel('KPI: นิยาม').fill('จำนวน defect ที่ลูกค้าแจ้งต่อเดือน');
  await d.getByLabel('Baseline').fill('10');
  await d.getByLabel('เป้าหมาย').fill('3');
  await confirmDialog(page, 'บันทึก');
  await transition(page, 'ACTION_PLANNED');

  // Step 7: อนุมัติมาตรการ ดำเนินการ และวัดผล
  await chooseActor(page, USERS.epg);
  await transition(page, 'ACTION_APPROVED');
  await chooseActor(page, USERS.owner);
  await transition(page, 'IN_PROGRESS');
  await openTab(page, 'มาตรการและประสิทธิผล');
  await page.getByRole('button', { name: 'เริ่มดำเนินการ' }).click();
  await expectToast(page, 'อัปเดตเป็น');
  await page.getByRole('button', { name: 'ทำเสร็จแล้ว' }).click();
  await expect(page.getByTestId('action-item').first()).toContainText('เสร็จแล้ว');
  await transition(page, 'EFFECTIVENESS_CHECK');
  await page.getByRole('button', { name: 'บันทึกผลวัดประสิทธิผล' }).click();
  await dialog(page).getByLabel('ค่าที่วัดได้').fill('2');
  await dialog(page).getByLabel('ขนาดตัวอย่าง (n)').fill('40');
  await dialog(page).getByLabel('แหล่งข้อมูล').fill('Jira (รายงานรายเดือน)');
  await dialog(page).getByRole('checkbox', { name: 'ใช้นิยามเดียวกับ baseline' }).check();
  await confirmDialog(page, 'บันทึก');

  // Step 8: ผู้ทบทวนตัดสินผ่าน บันทึกบทเรียน และปิด CAR
  await chooseActor(page, USERS.epg);
  await page.getByRole('button', { name: 'ทบทวน: ผ่าน' }).click();
  await confirmDialog(page);
  await openTab(page, 'ต้นทุนและบทเรียน');
  await page.getByRole('textbox', { name: 'บทเรียน' }).fill('ต้องวางเวลาเขียนเทสต์ไว้ในแผนตั้งแต่ต้น');
  await page.getByRole('button', { name: 'บันทึกบทเรียน' }).click();
  await expectToast(page, 'บันทึกบทเรียนแล้ว');
  await transition(page, 'CLOSED');
  await expectStatus(page, 'ปิดแล้ว');

  // Step 9: CAR ที่ปิดแล้วอ่านอย่างเดียว — ปุ่มแก้ไขบอกเหตุผล
  await openTab(page, 'ข้อมูลทั่วไป');
  await expect(page.getByRole('button', { name: 'บันทึกข้อมูลทั่วไป' })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(/CAR ปิดแล้ว \(อ่านอย่างเดียว/).first()).toBeVisible();
});
