import type { FiveWhysState } from './step6Storage';

export interface FiveWhysWaterfallSectionProps {
  state: FiveWhysState;
  canEdit: boolean;
  onChange: (next: FiveWhysState) => void;
}

/**
 * แผนภาพ 5 Whys แบบ Stepped Chevron Waterfall (ขั้นบันไดเฉียงลงขวา).
 * รองรับการแก้ข้อความแบบ inline (ทั้ง Problem Banner และแต่ละ Why), เพิ่ม Why ขั้นถัดไปได้ไม่จำกัด และลบขั้นเกินได้.
 */
export function FiveWhysWaterfallSection({ state, canEdit, onChange }: FiveWhysWaterfallSectionProps) {
  const updateProblem = (problemStatement: string) => {
    onChange({ ...state, problemStatement });
  };

  const updateStepAnswer = (index: number, answer: string) => {
    onChange({
      ...state,
      steps: state.steps.map((s, i) => (i === index ? { ...s, answer } : s)),
    });
  };

  const addNextWhy = () => {
    const nextNum = state.steps.length + 1;
    onChange({
      ...state,
      steps: [
        ...state.steps,
        {
          id: `why-${String(Date.now())}-${String(nextNum)}`,
          question: `ทำไม? (ขั้นที่ ${String(nextNum)})`,
          answer: '',
        },
      ],
    });
  };

  const removeStep = (index: number) => {
    if (state.steps.length <= 1) return;
    onChange({
      ...state,
      steps: state.steps.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="five-whys-scroll" data-testid="five-whys-waterfall">
      <div className="five-whys-canvas">
        {/* Top Problem Banner */}
        <div className="five-whys-problem-banner" data-testid="five-whys-problem-banner">
          <span className="five-whys-problem-tag">Problem</span>
          <input
            type="text"
            className="five-whys-problem-input"
            aria-label="ข้อความปัญหาหลัก (Problem)"
            data-testid="five-whys-problem-input"
            value={state.problemStatement}
            disabled={!canEdit}
            placeholder="ระบุปัญหาที่ต้องการวิเคราะห์ด้วย 5 Whys…"
            onChange={(e) => {
              updateProblem(e.target.value);
            }}
          />
        </div>

        {/* Stepped Chevron Rows */}
        <ol className="five-whys-steps" aria-label="ลำดับคำถาม 5 Whys">
          {state.steps.map((step, index) => (
            <li
              key={step.id}
              className="five-whys-row"
              style={{ marginLeft: `${String(Math.min(index, 8) * 1.75)}rem` }}
              data-testid={`five-whys-step-${String(index + 1)}`}
            >
              <div className="five-whys-chevron-badge" aria-hidden="true">
                <span className="five-whys-step-num">{index + 1}</span>
                <span className="five-whys-step-label">Why?</span>
              </div>
              <div className="five-whys-chevron-panel">
                <textarea
                  className="five-whys-answer-input"
                  rows={2}
                  aria-label={`คำตอบของ ${String(index + 1)} Why?`}
                  data-testid={`five-whys-answer-${String(index + 1)}`}
                  value={step.answer}
                  disabled={!canEdit}
                  placeholder={`ระบุคำตอบสำหรับ Why ที่ ${String(index + 1)}…`}
                  onChange={(e) => {
                    updateStepAnswer(index, e.target.value);
                  }}
                />
                {canEdit && state.steps.length > 1 && (
                  <button
                    type="button"
                    className="five-whys-remove-btn"
                    data-testid={`five-whys-remove-${String(index + 1)}`}
                    aria-label={`ลบ Why ขั้นที่ ${String(index + 1)}`}
                    title="ลบขั้นนี้"
                    onClick={() => {
                      removeStep(index);
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>

        {canEdit && (
          <div className="five-whys-footer">
            <button
              type="button"
              className="btn btn-secondary"
              data-testid="five-whys-add-next"
              onClick={addNextWhy}
            >
              + เพิ่ม Why ขั้นถัดไป (+ Add Next Why)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
