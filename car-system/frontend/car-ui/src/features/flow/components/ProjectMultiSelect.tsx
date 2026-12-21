import { useEffect, useRef, useState } from 'react';
import type { Project } from '../../../api/types';

export interface ProjectMultiSelectProps {
  projects: readonly Project[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * Dropdown แบบพับเก็บได้พร้อม Checkbox สำหรับเลือกหลายโครงการ (ใช้ใน Organization CAR)
 * รองรับ Select All (เลือกทั้งหมด) และแสดงสรุปโครงการที่เลือกบนปุ่ม trigger.
 */
export function ProjectMultiSelect({
  projects,
  selected,
  onChange,
  error,
  disabled = false,
}: ProjectMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const allCodes = projects.map((p) => p.code);
  const allSelected = allCodes.length > 0 && allCodes.every((code) => selected.includes(code));
  const someSelected = selected.length > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const toggleAll = () => {
    onChange(allSelected ? [] : allCodes);
  };

  const toggleOne = (code: string) => {
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  };

  const summary = (() => {
    if (selected.length === 0) return '— เลือกโครงการ (อย่างน้อย 2 โครงการ) —';
    if (selected.length <= 2) {
      return selected
        .map((code) => {
          const found = projects.find((p) => p.code === code);
          return found ? `${found.code} · ${found.name}` : code;
        })
        .join(', ');
    }
    return `เลือกแล้ว ${String(selected.length)} โครงการ`;
  })();

  return (
    <div className="field project-multiselect" ref={containerRef} data-testid="project-multiselect">
      <span className="field-label">
        โครงการ (เลือกอย่างน้อย 2) <span className="req" aria-hidden="true">*</span>
      </span>
      <button
        type="button"
        className={`project-multiselect-trigger${error ? ' is-invalid' : ''}`}
        data-testid="project-multiselect-trigger"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-describedby={error ? 'proj-err' : undefined}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
      >
        <span className={`project-multiselect-summary${selected.length === 0 ? ' muted' : ''}`}>
          {summary}
        </span>
        <span className="project-multiselect-caret" aria-hidden="true">
          {open ? '▲' : '▼'}
        </span>
      </button>

      {open && !disabled && (
        <div
          className="project-multiselect-panel"
          role="group"
          aria-label="รายการโครงการ"
          data-testid="project-multiselect-panel"
        >
          <label className="project-multiselect-item project-multiselect-all">
            <input
              ref={selectAllRef}
              type="checkbox"
              data-testid="project-select-all"
              checked={allSelected}
              onChange={toggleAll}
            />
            <span>เลือกทั้งหมด (Select All)</span>
          </label>
          <div className="project-multiselect-list">
            {projects.map((p) => (
              <label key={p.code} className="project-multiselect-item">
                <input
                  type="checkbox"
                  data-testid={`project-${p.code}`}
                  checked={selected.includes(p.code)}
                  onChange={() => {
                    toggleOne(p.code);
                  }}
                />
                <span>
                  {p.code} · {p.name}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {error && (
        <small id="proj-err" className="error-text" data-testid="project-codes-error">
          {error}
        </small>
      )}
    </div>
  );
}
