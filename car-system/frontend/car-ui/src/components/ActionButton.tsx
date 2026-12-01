import { useId, type ReactNode } from 'react';

/**
 * ปุ่มที่ถ้ากดไม่ได้ต้องอธิบายเหตุผล (blockers จาก backend) ทั้งด้วยข้อความใต้ปุ่มและ aria-describedby.
 * ใช้ aria-disabled แทน disabled เพื่อให้ยังโฟกัสด้วยคีย์บอร์ดและอ่านเหตุผลได้.
 * @param props การตั้งค่า
 * @returns JSX
 */
export function ActionButton({
  children,
  onClick,
  blockers = [],
  busy = false,
  tone = 'primary',
  showReasons = true,
}: {
  children: ReactNode;
  onClick: () => void;
  blockers?: string[];
  busy?: boolean;
  tone?: 'primary' | 'danger' | 'secondary';
  showReasons?: boolean;
}) {
  // Step 1: id สำหรับเชื่อมคำอธิบาย
  const id = useId();
  const disabled = blockers.length > 0 || busy;
  // Step 2: render ปุ่มพร้อมเหตุผล
  return (
    <span className="action-button">
      <button
        type="button"
        className={`btn btn-${tone}`}
        aria-disabled={disabled}
        aria-describedby={blockers.length > 0 ? id : undefined}
        title={blockers.length > 0 ? blockers.join('\n') : undefined}
        onClick={() => {
          if (!disabled) {
            onClick();
          }
        }}
      >
        {busy ? 'กำลังดำเนินการ…' : children}
      </button>
      {blockers.length > 0 && (
        <span id={id} className={showReasons ? 'blocker-text' : 'visually-hidden'}>
          ทำไม่ได้เพราะ: {blockers.join(' / ')}
        </span>
      )}
    </span>
  );
}
