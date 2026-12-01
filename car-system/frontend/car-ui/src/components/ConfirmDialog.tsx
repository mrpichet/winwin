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
  // Step 2: render (cancel event จาก Esc เรียก onCancel)
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
      >
        <h2 id={titleId}>{title}</h2>
        <div className="dialog-body">{children}</div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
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
