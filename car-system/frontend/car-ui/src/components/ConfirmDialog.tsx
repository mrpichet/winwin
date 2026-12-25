import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * กล่องยืนยันด้วย &lt;dialog&gt; มาตรฐาน (โฟกัสถูกกักใน dialog และปิดด้วย Esc ได้).
 * @param props การตั้งค่า
 * @returns JSX
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmText = 'ยืนยัน',
  cancelText = 'ยกเลิก',
  tone = 'primary',
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Step 1: เปิด/ปิด dialog ตาม prop
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) {
      return;
    }
    if (open && !d.open) {
      if (typeof d.showModal === 'function') {
        d.showModal();
      } else {
        d.setAttribute('open', '');
      }
    } else if (!open && d.open) {
      if (typeof d.close === 'function') {
        d.close();
      } else {
        d.removeAttribute('open');
      }
    }
  }, [open]);
  // Step 2: render (cancel event จาก Esc หรือคลิกพื้นที่ด้านนอกเรียก onCancel)
  return (
    <dialog
      ref={ref}
      className={`dialog dialog-${tone}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) {
          onCancel();
        }
      }}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
      >
        <div className="dialog-head">
          <span className={`dialog-icon dialog-icon-${tone}`} aria-hidden="true">
            {tone === 'danger' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            )}
          </span>
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="dialog-body">{children}</div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            {cancelText}
          </button>
          <button type="submit" className={`btn btn-${tone}`} disabled={busy || confirmDisabled}>
            {busy ? 'กำลังดำเนินการ…' : confirmText}
          </button>
        </div>
      </form>
    </dialog>
  );
}
