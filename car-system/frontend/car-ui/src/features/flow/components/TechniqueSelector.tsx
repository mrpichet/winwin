import {
  normalizeSelectedTechniques,
  OPTIONAL_ANALYSIS_TECHNIQUES,
  type AnalysisTechnique,
} from '../analysisTechniques';

export interface TechniqueSelectorProps {
  selected: readonly AnalysisTechnique[];
  onChange: (next: AnalysisTechnique[]) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * ตัวเลือกเทคนิควิเคราะห์เพิ่มเติม (Checkbox Cards) สำหรับหน้ากำหนดขอบเขตและปัญหา.
 * FMEA ถูกเปิดใช้งานให้อัตโนมัติเสมอโดยไม่ต้องเลือก/ยกเลิก.
 * @param props รายการที่เลือก, callback เปลี่ยนค่า, ข้อความผิดพลาด และสถานะปิดการใช้งาน
 * @returns JSX
 */
export function TechniqueSelector({ selected, onChange, error, disabled = false }: TechniqueSelectorProps) {
  const normalized = normalizeSelectedTechniques(selected);

  const toggle = (id: AnalysisTechnique) => {
    if (normalized.includes(id)) {
      onChange(normalizeSelectedTechniques(normalized.filter((item) => item !== id)));
    } else {
      onChange(normalizeSelectedTechniques([...normalized, id]));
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
      <legend>เทคนิควิเคราะห์เพิ่มเติม — เลือกได้มากกว่า 1 เทคนิค (ไม่บังคับ)</legend>
      <div className="technique-mandatory-note" data-testid="technique-mandatory-fmea">
        <span className="pill pill-system">FMEA (ระบบเลือกให้อัตโนมัติ)</span>
        <span className="technique-card-desc">
          Failure Mode and Effects Analysis / RPN — แสดงเป็นลำดับแรกในหน้าคำนวณวิเคราะห์เสมอ
        </span>
      </div>
      <div className="technique-card-grid">
        {OPTIONAL_ANALYSIS_TECHNIQUES.map((option) => {
          const checked = normalized.includes(option.id);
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
