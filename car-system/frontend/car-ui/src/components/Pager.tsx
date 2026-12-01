/**
 * ตัวแบ่งหน้า (server-side paging).
 * @param props หน้าปัจจุบัน (เริ่ม 0) จำนวนหน้า และ callback
 * @returns JSX
 */
export function Pager({
  page,
  totalPages,
  totalItems,
  onPage,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPage: (p: number) => void;
}) {
  // Step 1: ไม่มีหลายหน้า
  if (totalPages <= 1) {
    return <p className="muted pager-info">ทั้งหมด {totalItems} รายการ</p>;
  }
  // Step 2: ปุ่มก่อนหน้า/ถัดไป
  return (
    <nav className="pager" aria-label="แบ่งหน้า">
      <button type="button" className="btn" disabled={page <= 0} onClick={() => { onPage(page - 1); }}>
        ‹ ก่อนหน้า
      </button>
      <span aria-live="polite">
        หน้า {page + 1} / {totalPages} (ทั้งหมด {totalItems} รายการ)
      </span>
      <button type="button" className="btn" disabled={page >= totalPages - 1} onClick={() => { onPage(page + 1); }}>
        ถัดไป ›
      </button>
    </nav>
  );
}
