/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

/**
 * ตั้งค่า Vite + Vitest.
 * - ไม่ใช้ @vitejs/plugin-react (ไม่ได้รับอนุมัติ dependency) — ใช้ JSX transform ในตัวของ Vite (Oxc) แบบ automatic runtime
 *   ผลคือไม่มี React Fast Refresh: แก้ไฟล์แล้วหน้าเว็บจะ reload ทั้งหน้า
 * - dev server proxy /api ไปที่ backend (ค่าเริ่มต้น http://localhost:8080 เปลี่ยนได้ด้วย CAR_API_URL)
 */
export default defineConfig(() => {
  // Step 1: อ่านปลายทาง backend จาก environment (ถ้ามี)
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
  const apiTarget = env['CAR_API_URL'] ?? 'http://localhost:8080';
  // Step 2: คืนค่าตั้ง
  return {
    oxc: {
      jsx: { runtime: 'automatic' as const, importSource: 'react' },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: false },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      // ไม่ inline asset ใด ๆ เป็น data: script — CSP ของ backend อนุญาตเฉพาะ script-src 'self'
      assetsInlineLimit: 0,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      // CSS ไม่ถูกประมวลผลในการทดสอบ ยกเว้น tokens.css (ใช้ตรวจ contrast ใน tokens.test.ts)
      css: { include: [/tokens\.css/] },
    },
  };
});
