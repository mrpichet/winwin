import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/errors';

/**
 * หน่วงค่าที่เปลี่ยนเร็ว (เช่น ช่องค้นหา).
 * @param value ค่า
 * @param delayMs เวลาหน่วง
 * @returns ค่าหลังหน่วง
 */
export function useDebounced<T>(value: T, delayMs = 300): T {
  // Step 1: เก็บค่าที่หน่วงแล้ว
  const [debounced, setDebounced] = useState(value);
  // Step 2: ตั้งเวลาใหม่ทุกครั้งที่ค่าเปลี่ยน
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      clearTimeout(t);
    };
  }, [value, delayMs]);
  return debounced;
}

/** สถานะของการโหลดข้อมูล. */
export interface AsyncState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  setData: (data: T) => void;
}

/**
 * โหลดข้อมูลแบบ async พร้อมยกเลิกเมื่อ dependency เปลี่ยน.
 * @param loader ฟังก์ชันโหลด (รับ AbortSignal)
 * @param deps dependency
 * @returns สถานะ
 */
export function useAsync<T>(loader: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  // Step 1: state
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  // Step 2: โหลดเมื่อ deps หรือ tick เปลี่ยน
  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    loaderRef
      .current(ctrl.signal)
      .then((d) => {
        if (!ctrl.signal.aborted) {
          setData(d);
        }
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) {
          setError(e);
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) {
          setLoading(false);
        }
      });
    return () => {
      ctrl.abort();
    };
  }, [...deps, tick]); // deps ส่งมาจากผู้เรียก (ไม่ได้ใช้ eslint-plugin-react-hooks เพราะไม่ได้รับอนุมัติ)
  // Step 3: ฟังก์ชันโหลดใหม่
  const reload = useCallback(() => {
    setTick((t) => t + 1);
  }, []);
  return { data, error, loading, reload, setData };
}

/**
 * ข้อความ error สำหรับแสดงผล.
 * @param error ข้อผิดพลาด
 * @returns ข้อความ หรือ null
 */
export function useErrorText(error: unknown): string | null {
  // Step 1: ไม่มี error
  return error ? errorMessage(error) : null;
}
