import type { ReactNode } from 'react';

/**
 * โครงร่างระหว่างโหลด (skeleton).
 * @param props จำนวนแถว
 * @returns JSX
 */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  // Step 1: สร้างแถวว่างตามจำนวน
  return (
    <div className="skeleton" role="status" aria-label="กำลังโหลดข้อมูล">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-line" />
      ))}
      <span className="visually-hidden">กำลังโหลดข้อมูล…</span>
    </div>
  );
}

/**
 * สถานะไม่มีข้อมูล.
 * @param props ข้อความและปุ่มเสริม
 * @returns JSX
 */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  // Step 1: render
  return (
    <div className="empty-state">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}

/**
 * สถานะเกิดข้อผิดพลาดพร้อมปุ่มลองใหม่.
 * @param props ข้อความและการลองใหม่
 * @returns JSX
 */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  // Step 1: render พร้อม role=alert
  return (
    <div className="error-state" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          ลองอีกครั้ง
        </button>
      )}
    </div>
  );
}
