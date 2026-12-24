import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

/** ชนิดของข้อความแจ้ง. */
export type ToastTone = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  tone: ToastTone;
  text: string;
}

interface ToastValue {
  /** แสดงข้อความแจ้ง. */
  show: (text: string, tone?: ToastTone, durationMs?: number) => void;
}

const ToastContext = createContext<ToastValue>({ show: () => undefined });

/**
 * Provider ของ toast: แสดงข้อความในพื้นที่ aria-live ให้โปรแกรมอ่านหน้าจออ่านออกเสียง.
 * @param props children
 * @returns JSX
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  // Step 1: รายการ toast
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  // Step 2: เพิ่มและลบอัตโนมัติ
  const show = useCallback((text: string, tone: ToastTone = 'success', durationMs?: number) => {
    seq.current += 1;
    const id = seq.current;
    setItems((xs) => [...xs, { id, tone, text }]);
    setTimeout(() => {
      setItems((xs) => xs.filter((x) => x.id !== id));
    }, durationMs ?? (tone === 'error' ? 8000 : 4000));
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  // Step 3: render พื้นที่แจ้งเตือน (polite สำหรับทั่วไป, assertive สำหรับ error)
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {items
          .filter((t) => t.tone !== 'error')
          .map((t) => (
            <div key={t.id} className={`toast toast-${t.tone}`} role="status">
              {t.text}
            </div>
          ))}
      </div>
      <div className="toast-region toast-region-errors" aria-live="assertive">
        {items
          .filter((t) => t.tone === 'error')
          .map((t) => (
            <div key={t.id} className="toast toast-error" role="alert">
              {t.text}
              <button
                type="button"
                className="toast-close"
                aria-label="ปิดข้อความ"
                onClick={() => {
                  setItems((xs) => xs.filter((x) => x.id !== t.id));
                }}
              >
                ×
              </button>
            </div>
          ))}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * ใช้ toast.
 * @returns ฟังก์ชันแสดงข้อความ
 */
export function useToast(): ToastValue {
  // Step 1: อ่าน context
  return useContext(ToastContext);
}
