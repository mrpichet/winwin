import { useRef, type KeyboardEvent, type ReactNode } from 'react';

/** แท็บหนึ่งรายการ. */
export interface TabDef {
  id: string;
  label: string;
}

/**
 * แถบแท็บตามแบบ WAI-ARIA (ลูกศรซ้าย/ขวาเลื่อนแท็บ) — ผู้เรียกเก็บแท็บที่เลือกใน URL.
 * @param props แท็บ แท็บที่เลือก และ callback
 * @returns JSX
 */
export function Tabs({
  tabs,
  active,
  onChange,
  label,
  children,
}: {
  tabs: TabDef[];
  active: string;
  onChange: (id: string) => void;
  label: string;
  children: ReactNode;
}) {
  // Step 1: ref ของปุ่มเพื่อย้ายโฟกัส
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, tabs.findIndex((t) => t.id === active));
  // Step 2: คีย์บอร์ด
  const onKey = (e: KeyboardEvent) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabs.length - 1;
    const t = tabs[next];
    if (next >= 0 && t) {
      e.preventDefault();
      onChange(t.id);
      refs.current[next]?.focus();
    }
  };
  // Step 3: render
  return (
    <div className="tabs">
      <div role="tablist" aria-label={label} className="tablist" onKeyDown={onKey}>
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === active}
            aria-controls={`panel-${t.id}`}
            tabIndex={t.id === active ? 0 : -1}
            className="tab"
            onClick={() => {
              onChange(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} className="tabpanel" tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
