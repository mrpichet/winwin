import { ANALYSIS_TECHNIQUES, type AnalysisTechnique } from '../analysisTechniques';

export interface TechniqueSelectorProps {
  selected: readonly AnalysisTechnique[];
  onChange: (next: AnalysisTechnique[]) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * ตัวเลือกเทคนิควิเคราะห์แบบเลือกได้หลายรายการ (Checkbox Cards) สำหรับขั้นที่ 1.
 * @param props รายการที่เลือก, callback เปลี่ยนค่า, ข้อความผิดพลาด และสถานะปิดการใช้งาน
 * @returns JSX
 */
export function TechniqueSelector({ selected, onChange, error, disabled = false }: TechniqueSelectorProps) {
  const toggle = (id: AnalysisTechnique) => {
    if (selected.includes(id)) {
      onChange(selected.filter((item) => item !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  return (
    <fieldset
      className="technique-selector"
      disabled={disabled}
      aria-describedby={error ? 'techniques-err' : undefined}
      aria-invalid={error ? true : undefined}
      data-testid="technique-selector"
    >
      <legend>เทคนิควิเคราะห์ (ขั้นที่ 4) — เลือกได้มากกว่า 1 เทคนิค *</legend>
      <div className="technique-card-grid">
        {ANALYSIS_TECHNIQUES.map((option) => {
          const checked = selected.includes(option.id);
          return (
            <label
              key={option.id}
              className={`technique-card${checked ? ' technique-card-selected' : ''}`}
              data-testid={`technique-card-${option.id}`}
            >
              <input
                type="checkbox"
                data-testid={`technique-${option.id}`}
                checked={checked}
                onChange={() => {
                  toggle(option.id);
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
        <small id="techniques-err" className="error-text" data-testid="techniques-error">
          {error}
        </small>
      )}
    </fieldset>
  );
}
