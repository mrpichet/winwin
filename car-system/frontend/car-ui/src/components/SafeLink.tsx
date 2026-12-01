import type { ReactNode } from 'react';
import { safeHref } from '../lib/url';

/**
 * ลิงก์ภายนอกที่ปลอดภัย: อนุญาตเฉพาะ http/https และเปิดแท็บใหม่ด้วย rel="noopener noreferrer".
 * @param props URL และข้อความ
 * @returns JSX
 */
export function SafeLink({ href, children }: { href: string | null | undefined; children: ReactNode }) {
  // Step 1: ตรวจ URL
  const safe = safeHref(href);
  if (!safe) {
    return <span className="muted">{children}</span>;
  }
  // Step 2: render ลิงก์
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (เปิดในแท็บใหม่)</span>
    </a>
  );
}
