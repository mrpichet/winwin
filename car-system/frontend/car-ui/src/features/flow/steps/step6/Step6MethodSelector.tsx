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
 * การ์ดเลือกวิธีวิเคราะห์สาเหตุรากแบบ Multi-select Checkbox Cards (Fishbone / 5 Whys / FMEA).
 */
export function Step6MethodSelector({
  options,
  selected,
  error,
  onToggle,
}: Step6MethodSelectorProps) {
  return (
    <fieldset
      className="technique-selector"
      aria-describedby={error ? 'rc-methods-err' : undefined}
      aria-invalid={error ? true : undefined}
      data-testid="rc-method-selector"
    >
      <legend>วิธีวิเคราะห์สาเหตุราก — เลือกได้มากกว่า 1 วิธี *</legend>
      <div className="technique-card-grid">
        {options.map((option) => {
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
