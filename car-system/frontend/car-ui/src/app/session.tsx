import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSession, setActor as apiSetActor } from '../api/endpoints';
import type { SessionInfo, User, YearFormat } from '../api/types';

/** ค่าที่ให้บริการผ่าน SessionContext. */
export interface SessionValue {
  actor: User | null;
  users: User[];
  yearFormat: YearFormat;
  ready: boolean;
  error: unknown;
  /** เลือกผู้กระทำใหม่. */
  setActor: (userId: string) => Promise<void>;
  /** โหลด session ใหม่ (เช่น หลังรีเซ็ตข้อมูล). */
  refresh: () => Promise<void>;
  /** ชื่อผู้ใช้จาก id. */
  userName: (id: string | null | undefined) => string;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Provider ของ session: โหลด GET /session ตอนเริ่ม (ได้ cookie XSRF-TOKEN ด้วย).
 * @param props children
 * @returns JSX
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  // Step 1: state
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Step 2: โหลด session
  const refresh = useCallback(async () => {
    try {
      setInfo(await getSession());
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  // Step 3: เปลี่ยนผู้กระทำ
  const setActor = useCallback(async (userId: string) => {
    setInfo(await apiSetActor(userId));
  }, []);
  // Step 4: รวมค่า
  const value = useMemo<SessionValue>(() => {
    const users = info?.users ?? [];
    return {
      actor: info?.actor ?? null,
      users,
      yearFormat: info?.yearFormat ?? 'BE',
      ready: info !== null,
      error,
      setActor,
      refresh,
      userName: (id) => (id ? (users.find((u) => u.id === id)?.name ?? id) : '-'),
    };
  }, [info, error, setActor, refresh]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * ใช้ค่าจาก SessionContext.
 * @returns ค่า session
 */
export function useSession(): SessionValue {
  // Step 1: ต้องอยู่ใต้ Provider
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return ctx;
}

/**
 * Provider สำหรับทดสอบ (กำหนดค่าเองได้).
 * @param props ค่าและ children
 * @returns JSX
 */
export function TestSessionProvider({ value, children }: { value: Partial<SessionValue>; children: ReactNode }) {
  // Step 1: เติมค่าเริ่มต้น
  const full: SessionValue = {
    actor: null,
    users: [],
    yearFormat: 'BE',
    ready: true,
    error: null,
    setActor: () => Promise.resolve(),
    refresh: () => Promise.resolve(),
    userName: (id) => id ?? '-',
    ...value,
  };
  return <SessionContext.Provider value={full}>{children}</SessionContext.Provider>;
}
