/**
 * แถบขั้นตอนแบบกดเลือกได้ (ใช้กับ CAR Flow 9 ขั้น): ไปได้เฉพาะขั้นที่ผ่านแล้วและขั้นถัดไป.
 * @param props ชื่อขั้น ขั้นที่เปิดอยู่ ขั้นที่ผ่านแล้ว และ callback
 * @returns JSX
 */
export function FlowStepper({
  steps,
  current,
  completed,
  onSelect,
}: {
  steps: readonly string[];
  /** ขั้นที่เปิดอยู่ (1-based) */
  current: number;
  /** ขั้นที่ผ่านแล้วสูงสุด (0 = ยังไม่ผ่านขั้นใด) */
  completed: number;
  onSelect: (step: number) => void;
}) {
  // Step 1: render เป็น ordered list ของปุ่ม
  return (
    <nav aria-label="ขั้นตอนของ CAR Flow" className="stepper flow-stepper">
      <ol>
        {steps.map((label, i) => {
          const n = i + 1;
          const done = n <= completed;
          const reachable = n <= completed + 1;
          const state = n === current ? 'current' : done ? 'done' : 'todo';
          return (
            <li key={label} className={`step step-${state}`}>
              <button
                type="button"
                className="step-button"
                data-testid={`step-${String(n)}`}
                aria-current={n === current ? 'step' : undefined}
                disabled={!reachable}
                onClick={() => {
                  onSelect(n);
                }}
              >
                <span className="step-index" aria-hidden="true">
                  {done && n !== current ? '✓' : n}
                </span>
                <span className="step-label">{label}</span>
                <span className="visually-hidden">
                  {done ? ' (ผ่านแล้ว)' : reachable ? ' (ทำได้)' : ' (ต้องทำขั้นก่อนหน้าก่อน)'}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
