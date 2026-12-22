import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { errorMessage } from '../api/errors';
import { useSession } from './session';
import { applyTheme, loadTheme, type ThemeMode } from './theme';

const NAV: { to: string; label: string }[] = [
  { to: '/flows/organization', label: 'CAR Organization Database' },
  { to: '/flows/project', label: 'CAR Project Database' },
  { to: '/flows/product-service', label: 'CAR Product & Service Database' },
];

/**
 * โครงหน้าหลัก: ส่วนหัว (เมนู, โหมดสี) และพื้นที่เนื้อหา.
 * @param props children
 * @returns JSX
 */
export function Layout({ children }: { children: ReactNode }) {
  // Step 1: session และธีมสี
  const session = useSession();
  const [theme, setTheme] = useState<ThemeMode>(loadTheme);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  // Step 2: render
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
          <span className="brand-text">Causal Analysis and Resolution</span>
        </div>
        <div className="header-controls">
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
