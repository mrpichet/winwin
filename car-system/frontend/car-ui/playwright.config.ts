import { defineConfig } from '@playwright/test';

/**
 * ตั้งค่า Playwright E2E.
 * - ค่าเริ่มต้น: เปิด JAR ของ backend (ต้อง build ก่อนด้วย scripts/build) ที่พอร์ต 8091 พร้อมไฟล์ข้อมูลแยกใน e2e/.data
 * - ถ้าตั้ง E2E_BASE_URL จะใช้เซิร์ฟเวอร์ที่รันอยู่แล้วแทน (ข้อมูลจะถูกรีเซ็ตเป็นข้อมูลตัวอย่างก่อนทุกเทสต์)
 * - รันทีละเทสต์ (workers: 1) เพราะทุกเทสต์ใช้ข้อมูลชุดเดียวกันบน backend
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const external = env['E2E_BASE_URL'];
const port = 8091;
const isWin = (globalThis as { process?: { platform?: string } }).process?.platform === 'win32';
const mvnw = isWin ? '..\\..\\backend\\mvnw.cmd -f ..\\..\\backend\\pom.xml' : '../../backend/mvnw -f ../../backend/pom.xml';
const browserPath = env['PLAYWRIGHT_CHROMIUM_PATH'];

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/flow.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    headless: true,
    baseURL: external ?? `http://localhost:${String(port)}`,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    trace: 'off',
    actionTimeout: 15_000,
    ...(browserPath ? { launchOptions: { executablePath: browserPath } } : {}),
  },
  ...(external
    ? {}
    : {
        webServer: {
          command: `${mvnw} spring-boot:test-run -Dspring-boot.run.profiles=test -Dspring-boot.run.arguments="--server.port=${String(port)}"`,
          url: `http://localhost:${String(port)}/actuator/health`,
          reuseExistingServer: false,
          timeout: 120_000,
        },
      }),
});
