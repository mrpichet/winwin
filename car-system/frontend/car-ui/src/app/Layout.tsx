import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { errorMessage } from '../api/errors';
import { ROLE_LABEL } from '../lib/labels';
import { useSession } from './session';
import { applyTheme, loadTheme, type ThemeMode } from './theme';
import { useToast } from './toast';

const NAV: { to: string; label: string }[] = [
  { to: '/cars', label: 'รายการ CAR' },
  { to: '/cars/new', label: 'สร้าง CAR' },
  { to: '/flows', label: 'CAR Flow (Org/Project)' },
  { to: '/approvals', label: 'รออนุมัติ' },
  { to: '/my-actions', label: 'งานของฉัน' },
  { to: '/reports', label: 'รายงาน' },
  { to: '/workflow-evidence', label: 'หลักฐาน workflow' },
  { to: '/lessons', label: 'บทเรียน' },
  { to: '/costs', label: 'ต้นทุน' },
  { to: '/settings', label: 'ตั้งค่า' },
];

/**
 * โครงหน้าหลัก: ส่วนหัว (เมนู, "ทำงานในนามของ", โหมดสี) และพื้นที่เนื้อหา.
 * @param props children
 * @returns JSX
 */
export function Layout({ children }: { children: ReactNode }) {
  // Step 1: session และ toast
  const session = useSession();
  const toast = useToast();
  const [theme, setTheme] = useState<ThemeMode>(loadTheme);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  // Step 2: เปลี่ยนผู้กระทำ
  const onActor = async (userId: string) => {
    try {
      await session.setActor(userId);
      const u = session.users.find((x) => x.id === userId);
      toast.show(`ทำงานในนามของ ${u?.name ?? userId}`, 'info');
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };
  // Step 3: render
  return (
    <div className="app">
      <a href="#main" className="skip-link">
        ข้ามไปยังเนื้อหา
      </a>
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            CAR
          </span>
          <span className="brand-text">ระบบวิเคราะห์สาเหตุและแก้ไขปัญหา</span>
        </div>
        <div className="header-controls">
          <label className="actor-select">
            <span>ทำงานในนามของ</span>
            <select
              data-testid="actor-select"
              value={session.actor?.id ?? ''}
              onChange={(e) => {
                void onActor(e.target.value);
              }}
            >
              <option value="" disabled>
                — เลือกผู้ใช้ —
              </option>
              {session.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.roles.map((r) => ROLE_LABEL[r]).join(', ')})
                </option>
              ))}
            </select>
          </label>
          <label className="theme-select">
            <span className="visually-hidden">โหมดสี</span>
            <select
              value={theme}
              onChange={(e) => {
                setTheme(e.target.value as ThemeMode);
              }}
              aria-label="โหมดสี"
            >
              <option value="system">ตามระบบ</option>
              <option value="light">โหมดสว่าง</option>
              <option value="dark">โหมดมืด</option>
            </select>
          </label>
        </div>
      </header>
      <nav className="app-nav" aria-label="เมนูหลัก">
        <ul>
          {NAV.map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={n.to === '/cars'}>
                {n.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {session.ready && !session.actor && (
        <div className="banner banner-warning" role="note">
          ยังไม่ได้เลือกผู้ใช้ — เลือกชื่อในเมนู "ทำงานในนามของ" ก่อนบันทึกหรืออนุมัติข้อมูล (ระบบนี้ไม่มีการยืนยันตัวตน)
        </div>
      )}
      {session.error !== null && (
        <div className="banner banner-danger" role="alert">
          {errorMessage(session.error)}
        </div>
      )}
      <main id="main" className="app-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="app-footer">
        ระบบ CAR สำหรับใช้งานภายในเครือข่ายองค์กร · เวลาแสดงตามเขตเวลา Asia/Bangkok
      </footer>
    </div>
  );
}
