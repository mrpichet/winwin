import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { errorMessage } from '../api/errors';
import { ROLE_LABEL } from '../lib/labels';
import { useSession } from './session';
import { applyTheme, loadTheme, type ThemeMode } from './theme';
import { useToast } from './toast';

const NAV: { to: string; label: string }[] = [
  { to: '/flows/organization', label: 'CAR Organization Database' },
  { to: '/flows/project', label: 'CAR Project Database' },
  { to: '/flows/product-service', label: 'CAR Product & Service Database' },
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
          <div className="theme-control">
            <span className="theme-control-label">ธีม</span>
            <button
              type="button"
              className="theme-toggle"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="สลับโหมดสว่างและโหมดมืด"
              data-testid="theme-toggle"
              onClick={() => { setTheme((current) => current === 'dark' ? 'light' : 'dark'); }}
            >
              <span className="theme-toggle-track" aria-hidden="true">
                <span className="theme-toggle-thumb" />
              </span>
              <span>{theme === 'dark' ? 'มืด' : 'สว่าง'}</span>
            </button>
          </div>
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
