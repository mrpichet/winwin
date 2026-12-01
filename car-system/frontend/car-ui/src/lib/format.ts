/**
 * จัดรูปแบบตัวเลขแบบไทย.
 * @param value ค่า
 * @param digits จำนวนทศนิยมสูงสุด
 * @returns ข้อความ หรือ "-"
 */
export function formatNumber(value: number | null | undefined, digits = 2): string {
  // Step 1: ไม่มีค่า
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '-';
  }
  // Step 2: Intl
  return new Intl.NumberFormat('th-TH', { maximumFractionDigits: digits }).format(value);
}

/**
 * จัดรูปแบบร้อยละ 2 ตำแหน่ง (เช่น 93.10%).
 * @param value ค่าร้อยละ
 * @returns ข้อความ
 */
export function formatPercent(value: number | null | undefined): string {
  // Step 1: ไม่มีค่า
  if (value === null || value === undefined) {
    return '-';
  }
  // Step 2: ทศนิยม 2 ตำแหน่งคงที่
  return `${value.toFixed(2)}%`;
}

/**
 * จัดรูปแบบเงินบาท.
 * @param value ค่า
 * @returns ข้อความ
 */
export function formatBaht(value: number | null | undefined): string {
  // Step 1: ไม่มีค่า
  if (value === null || value === undefined) {
    return '-';
  }
  // Step 2: Intl currency
  return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 0 }).format(value);
}
