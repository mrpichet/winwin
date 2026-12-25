/**
 * นิยาม 3 กลุ่มหลัก (Phases) ของ CAR Workflow 9 ขั้นตอน.
 */
export interface WorkflowPhase {
  id: string;
  title: string;
  /** ช่วงลำดับขั้นแบบ 1-based [start, end] (รวมปลายทั้งสองด้าน) */
  stepRange: readonly [number, number];
}

export const WORKFLOW_PHASES: readonly WorkflowPhase[] = [
  { id: 'select-problem', title: 'Select Problems', stepRange: [1, 5] },
  { id: 'select-root-cause', title: 'Analyze Root Cause & Propose Action Proposals', stepRange: [6, 6] },
  { id: 'select-solution', title: 'Select Solution', stepRange: [7, 8] },
] as const;

/** เฟสแบบกระชับ 4 ขั้นสำหรับ Project CAR โหมด Single Problem (ข้ามขั้น 1.1–1.4 อัตโนมัติ) */
export const SINGLE_PROBLEM_PHASES: readonly WorkflowPhase[] = [
  { id: 'select-problem', title: 'Select Problems', stepRange: [1, 1] },
  { id: 'select-root-cause', title: 'Analyze Root Cause & Propose Action Proposals', stepRange: [6, 6] },
  { id: 'select-solution', title: 'Select Solution', stepRange: [7, 8] },
] as const;

export interface WorkflowStepperProps {
  steps?: readonly string[];
  /** ขั้นที่เปิดอยู่ (1-based) */
  current: number;
  /** ขั้นที่ผ่านแล้วสูงสุด (0 = ยังไม่ผ่านขั้นใด) */
  completed: number;
  onSelect: (step: number) => void;
  phases?: readonly WorkflowPhase[];
}

/**
 * แถบขั้นตอนแบบ 3 กล่องหลักแนวนอน (Select Problem / Select Root Cause / Select Solution)
 * โดยยังคงสถานะของแต่ละขั้นย่อย (1–9) และการนำทางไว้ครบถ้วน.
 * @param props ขั้นที่เปิดอยู่ ขั้นที่ผ่านแล้ว และ callback
 * @returns JSX
 */
export function WorkflowStepper({
  current,
  completed,
  onSelect,
  phases = WORKFLOW_PHASES,
}: WorkflowStepperProps) {
  return (
    <nav aria-label="ขั้นตอนของ CAR Flow" className="workflow-stepper" data-testid="workflow-stepper">
      <ol className="workflow-phase-grid">
        {phases.map((phase, index) => {
          const [start, end] = phase.stepRange;
          const totalInPhase = end - start + 1;
          const doneInPhase = Math.max(0, Math.min(totalInPhase, completed - start + 1));
          const allDone = doneInPhase >= totalInPhase;
          const isActive = current >= start && current <= end;
          const reachable = start <= completed + 1;
          const phaseState = isActive ? 'active' : allDone ? 'done' : 'pending';

          const targetStep = isActive
            ? start
            : allDone
              ? start
              : Math.min(end, Math.max(start, completed + 1));

          return (
            <li key={phase.id} className="workflow-phase-item">
              <button
                type="button"
                className={`workflow-phase workflow-phase-${phaseState}`}
                data-testid={`phase-${phase.id}`}
                data-state={phaseState}
                aria-current={isActive ? 'step' : undefined}
                disabled={!reachable}
                onClick={() => {
                  onSelect(targetStep);
                }}
              >
                <span className="workflow-phase-icon" aria-hidden="true">
                  {allDone && !isActive ? '✓' : index + 1}
                </span>
                <span className="workflow-phase-title">{phase.title}</span>
                <span className="workflow-phase-progress" aria-label={`ผ่านแล้ว ${String(doneInPhase)} จาก ${String(totalInPhase)} ขั้น`}>
                  {doneInPhase}/{totalInPhase}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
