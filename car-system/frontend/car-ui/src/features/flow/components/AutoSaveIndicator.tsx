import { useEffect, useState } from 'react';
import { subscribeAutoSaveStatus, type AutoSaveSnapshot } from '../useAutoSave';

/**
 * แถบสถานะการบันทึกอัตโนมัติ (Saving / Saved / Error with Retry) แสดงในหัวหน้า CAR Flow.
 */
export function AutoSaveIndicator() {
  const [snap, setSnap] = useState<AutoSaveSnapshot>({
    status: 'idle',
    lastSavedAt: null,
    error: null,
  });

  useEffect(() => subscribeAutoSaveStatus(setSnap), []);

  if (snap.status === 'idle') return null;

  if (snap.status === 'saving') {
    return (
      <span
        className="autosave-badge autosave-saving"
        role="status"
        aria-live="polite"
        data-testid="autosave-status"
      >
        กำลังบันทึก...
      </span>
    );
  }

  if (snap.status === 'saved') {
    return (
      <span
        className="autosave-badge autosave-saved"
        role="status"
        aria-live="polite"
        data-testid="autosave-status"
      >
        บันทึกอัตโนมัติแล้ว{snap.lastSavedAt ? ` · ${snap.lastSavedAt}` : ''}
      </span>
    );
  }

  return (
    <button
      type="button"
      className="autosave-badge autosave-error"
      role="alert"
      title={snap.error ?? 'บันทึกอัตโนมัติไม่สำเร็จ'}
      data-testid="autosave-status"
      onClick={() => {
        snap.retry?.();
      }}
    >
      บันทึกไม่สำเร็จ — ลองใหม่
    </button>
  );
}
