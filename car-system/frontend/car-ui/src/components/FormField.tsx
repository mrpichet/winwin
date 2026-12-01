import { useId, type ReactElement } from 'react';
import { cloneElement } from 'react';

/**
 * ช่องกรอกพร้อมป้ายกำกับ คำอธิบาย และข้อความผิดพลาด (เชื่อมด้วย aria-describedby / aria-invalid).
 * @param props ป้าย ข้อความช่วย error และ input element
 * @returns JSX
 */
export function FormField({
  label,
  hint,
  error,
  required = false,
  children,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean;
  children: ReactElement<Record<string, unknown>>;
}) {
  // Step 1: id ของช่องและคำอธิบาย
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint ? hintId : null, error ? errId : null].filter(Boolean).join(' ') || undefined;
  // Step 2: ใส่ attribute ให้ input
  const input = cloneElement(children, {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': required || undefined,
  });
  return (
    <div className={`field${error ? ' field-error' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true" className="required"> *</span>}
      </label>
      {input}
      {hint && (
        <small id={hintId} className="hint">
          {hint}
        </small>
      )}
      {error && (
        <small id={errId} className="error-text">
          {error}
        </small>
      )}
    </div>
  );
}
