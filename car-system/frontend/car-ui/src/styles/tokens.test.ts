import { describe, expect, it } from 'vitest';
import css from './tokens.css?raw';

/**
 * อ่าน token สีจาก tokens.css (รูปแบบ `--name: light-dark(#light, #dark);`).
 * @param source เนื้อหา CSS
 * @returns map ชื่อ token → [สีโหมดสว่าง, สีโหมดมืด]
 */
function parseTokens(source: string): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>();
  // Step 1: จับเฉพาะ token ที่เป็นสี hex คู่
  const re = /--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi;
  for (const m of source.matchAll(re)) {
    out.set(m[1] ?? '', [m[2] ?? '', m[3] ?? '']);
  }
  return out;
}

/**
 * relative luminance ตาม WCAG 2.x.
 * @param hex สี #rrggbb
 * @returns ค่าความสว่างสัมพัทธ์ 0–1
 */
function luminance(hex: string): number {
  // Step 1: แปลงแต่ละช่องสีเป็น linear RGB
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  // Step 2: ถ่วงน้ำหนักตามสูตร
  return 0.2126 * (lin[0] ?? 0) + 0.7152 * (lin[1] ?? 0) + 0.0722 * (lin[2] ?? 0);
}

/**
 * contrast ratio ระหว่างสองสี.
 * @param a สีที่หนึ่ง
 * @param b สีที่สอง
 * @returns อัตราส่วน 1–21
 */
function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((l1 ?? 0) + 0.05) / ((l2 ?? 0) + 0.05);
}

const tokens = parseTokens(css);

/** คู่ข้อความ/พื้นหลัง: ต้อง ≥ 4.5:1 (WCAG 1.4.3 AA) */
const TEXT_PAIRS: [string, string][] = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['text', 'neutral-bg'],
  ['text-muted', 'bg'],
  ['text-muted', 'surface'],
  ['text-muted', 'surface-2'],
  ['primary', 'surface'],
  ['primary', 'bg'],
  ['primary-text', 'primary'],
  ['danger', 'surface'],
  ['danger', 'danger-bg'],
  ['warning', 'warning-bg'],
  ['success', 'success-bg'],
  ['info', 'info-bg'],
  ['chart-axis', 'surface'],
];

/** ขอบเขตการ์ด/ช่องกรอก/โฟกัส/สีกราฟ: ต้อง ≥ 3:1 (WCAG 1.4.11 AA) */
const UI_PAIRS: [string, string][] = [
  ['border', 'surface'],
  ['border', 'bg'],
  ['focus', 'surface'],
  ['series-1', 'surface'],
  ['series-2', 'surface'],
  ['series-3', 'surface'],
  ['series-alert', 'surface'],
  ['series-muted', 'surface'],
  ['chart-axis', 'surface'],
];

describe('design tokens: WCAG AA contrast', () => {
  it.each([0, 1] as const)('ทุกคู่ผ่านเกณฑ์ (โหมด %s: 0 = สว่าง, 1 = มืด)', (mode) => {
    const fails: string[] = [];
    // Step 1: ตรวจคู่ข้อความ 4.5:1 และคู่ UI 3:1
    for (const [pairs, min] of [
      [TEXT_PAIRS, 4.5],
      [UI_PAIRS, 3],
    ] as const) {
      for (const [fg, bg] of pairs) {
        const f = tokens.get(fg)?.[mode];
        const b = tokens.get(bg)?.[mode];
        expect(f, `token --${fg}`).toBeDefined();
        expect(b, `token --${bg}`).toBeDefined();
        const ratio = contrast(f ?? '#000000', b ?? '#000000');
        if (ratio < min) fails.push(`--${fg} on --${bg}: ${ratio.toFixed(2)} < ${String(min)}`);
      }
    }
    // Step 2: ต้องไม่มีคู่ที่ไม่ผ่าน
    expect(fails).toEqual([]);
  });
});
