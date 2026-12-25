import type { RootCauseMethod } from '../../../../api/flowTypes';

export interface RootCauseMethodOption {
  id: RootCauseMethod;
  label: string;
  description: string;
}

export interface Step6MethodSelectorProps {
  options: readonly RootCauseMethodOption[];
  selected: readonly RootCauseMethod[];
  error?: string;
  onToggle: (method: RootCauseMethod) => void;
}

/**
 * การ์ดเลือกวิธีวิเคราะห์สาเหตุรากเพิ่มเติม (Fishbone / 5 Whys).
 * FMEA ถูกเปิดใช้งานให้อัตโนมัติเสมอตั้งแต่ขั้นที่ 1.3 โดยไม่ต้องกดเลือกซ้ำ.
 */
export function Step6MethodSelector({
  options,
  selected,
  error,
  onToggle,
}: Step6MethodSelectorProps) {
  const optionalOptions = options.filter((o) => o.id !== 'FMEA');

  return (
    <fieldset
      className="technique-selector"
      aria-describedby={error ? 'rc-methods-err' : undefined}
      aria-invalid={error ? true : undefined}
      data-testid="rc-method-selector"
    >
      <legend>วิธีวิเคราะห์สาเหตุรากเพิ่มเติม — เลือกได้มากกว่า 1 วิธี (ไม่บังคับ)</legend>
      <div className="technique-mandatory-note" data-testid="rc-mandatory-fmea">
        <span className="pill pill-system">FMEA (ระบบเลือกให้อัตโนมัติ)</span>
        <span className="technique-card-desc">
          ตาราง FMEA เชื่อมข้อมูลจากขั้นที่ 1.3 — เปิดดูและแก้ไขได้ทันทีโดยไม่ต้องเลือกเพิ่ม
        </span>
      </div>
      <div className="technique-card-grid">
        {optionalOptions.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <label
              key={option.id}
              className={`technique-card${checked ? ' technique-card-selected' : ''}`}
              data-testid={`rc-method-card-${option.id}`}
            >
              <input
                type="checkbox"
                data-testid={`rc-method-${option.id}`}
                checked={checked}
                onChange={() => {
                  onToggle(option.id);
                }}
              />
              <span className="technique-card-body">
                <span className="technique-card-title">{option.label}</span>
                <span className="technique-card-desc">{option.description}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <small id="rc-methods-err" className="error-text" data-testid="rc-methods-error">
          {error}
        </small>
      )}
    </fieldset>
  );
}
