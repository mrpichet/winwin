import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../api/errors';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface AutoSaveSnapshot {
  status: AutoSaveStatus;
  lastSavedAt: string | null;
  error: string | null;
  retry?: () => void;
}

type StatusListener = (snapshot: AutoSaveSnapshot) => void;
const listeners = new Set<StatusListener>();
let currentGlobalSnapshot: AutoSaveSnapshot = {
  status: 'idle',
  lastSavedAt: null,
  error: null,
};

export function emitAutoSaveStatus(snapshot: AutoSaveSnapshot): void {
  currentGlobalSnapshot = snapshot;
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function subscribeAutoSaveStatus(listener: StatusListener): () => void {
  listeners.add(listener);
  listener(currentGlobalSnapshot);
  return () => {
    listeners.delete(listener);
  };
}

export function resetAutoSaveStatus(): void {
  emitAutoSaveStatus({ status: 'idle', lastSavedAt: null, error: null });
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export interface UseAutoSaveOptions<TPayload> {
  /** ปิดการทำงานเมื่อเป็นโหมดอ่านอย่างเดียวหรือยังไม่ได้สร้าง flow */
  enabled: boolean;
  /** ระยะเวลา debounce สำหรับการพิมพ์ข้อความ/ตัวเลข (ms) */
  debounceMs?: number;
  /** ฟังก์ชันบันทึกจริงไปยัง backend (ต้องคืนค่าหลังบันทึกสำเร็จ) */
  onSave: (payload: TPayload) => Promise<void>;
}

/**
 * Shared Auto-Save hook ที่รองรับ:
 * - saveNow(payload): บันทึกทันที (เช่น เพิ่ม/ลบแถว, drag-and-drop, ติ๊ก checkbox)
 * - scheduleDebounced(payload): หน่วงเวลา 600ms ระหว่างพิมพ์
 * - flush(): บังคับบันทึกคิวที่ค้างอยู่ก่อนเปลี่ยนหน้า
 * - Serialization queue: ป้องกัน race condition และ version conflict โดยส่งคำขอทีละครั้งและใช้ payload ล่าสุดเสมอ
 */
export function useAutoSave<TPayload>({
  enabled,
  debounceMs = 600,
  onSave,
}: UseAutoSaveOptions<TPayload>) {
  const [snapshot, setSnapshot] = useState<AutoSaveSnapshot>({
    status: 'idle',
    lastSavedAt: null,
    error: null,
  });

  const onSaveRef = useRef(onSave);
  const enabledRef = useRef(enabled);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const pendingPayloadRef = useRef<TPayload | null>(null);
  const lastPayloadRef = useRef<TPayload | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const publish = useCallback((next: AutoSaveSnapshot) => {
    if (mountedRef.current) {
      setSnapshot(next);
    }
    emitAutoSaveStatus(next);
  }, []);

  const runLoop = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;

    const hasPending = () => pendingPayloadRef.current !== null;

    const task = (async () => {
      while (pendingPayloadRef.current !== null) {
        const nextPayload = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        lastPayloadRef.current = nextPayload;
        publish({ status: 'saving', lastSavedAt: currentGlobalSnapshot.lastSavedAt, error: null });
        try {
          await onSaveRef.current(nextPayload);
          if (!hasPending()) {
            publish({ status: 'saved', lastSavedAt: formatTimeNow(), error: null });
          }
        } catch (reason) {
          publish({
            status: 'error',
            lastSavedAt: currentGlobalSnapshot.lastSavedAt,
            error: errorMessage(reason),
            retry: () => {
              if (lastPayloadRef.current !== null) {
                pendingPayloadRef.current = lastPayloadRef.current;
                void runLoop();
              }
            },
          });
          break;
        }
      }
    })();

    inFlightRef.current = task;
    try {
      await task;
    } finally {
      if (inFlightRef.current === task) {
        inFlightRef.current = null;
      }
    }
  }, [publish]);

  const saveNow = useCallback(
    (payload: TPayload) => {
      if (!enabledRef.current) return;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      pendingPayloadRef.current = payload;
      void runLoop();
    },
    [runLoop],
  );

  const scheduleDebounced = useCallback(
    (payload: TPayload) => {
      if (!enabledRef.current) return;
      pendingPayloadRef.current = payload;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void runLoop();
      }, debounceMs);
    },
    [debounceMs, runLoop],
  );

  const flush = useCallback(async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (inFlightRef.current) {
      await inFlightRef.current;
    }
    if (pendingPayloadRef.current !== null && enabledRef.current) {
      await runLoop();
    }
  }, [runLoop]);

  const retry = useCallback(() => {
    if (lastPayloadRef.current !== null && enabledRef.current) {
      pendingPayloadRef.current = lastPayloadRef.current;
      void runLoop();
    }
  }, [runLoop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingPayloadRef.current !== null && enabledRef.current) {
        void runLoop();
      }
    };
  }, [runLoop]);

  return {
    snapshot,
    saveNow,
    scheduleDebounced,
    flush,
    retry,
  };
}
