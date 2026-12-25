import { useState } from 'react';
import { reorderList } from '../../../../lib/listUtils';
import type { FiveWhysState, FiveWhysStepItem } from './step6Storage';

export interface FiveWhysWaterfallSectionProps {
  flowCode?: string;
  categories?: readonly { groupId: string; name: string }[];
  state: FiveWhysState;
  canEdit: boolean;
  onChange: (next: FiveWhysState) => void;
}

interface SingleWaterfallEntry {
  groupId: string;
  title: string;
  problemStatement: string;
  steps: FiveWhysStepItem[];
}

/**
 * แผนภาพ 5 Whys แบบ Stepped Chevron Waterfall (ขั้นบันไดเฉียงลงขวา) แยกตามแต่ละหมวดปัญหาที่เลือกจากขั้นที่ 5.
 * รองรับการแก้ข้อความแบบ inline (ทั้ง Problem Banner และแต่ละ Why), เพิ่ม Why ขั้นถัดไปได้ไม่จำกัด และลบขั้นเกินได้.
 */
export function FiveWhysWaterfallSection({
  flowCode,
  categories,
  state,
  canEdit,
  onChange,
}: FiveWhysWaterfallSectionProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [dragStep, setDragStep] = useState<{ groupId: string; index: number } | null>(null);
  const [overStep, setOverStep] = useState<{ groupId: string; index: number } | null>(null);

  const entries: SingleWaterfallEntry[] =
    categories && categories.length > 0 && state.byGroup
      ? categories.map((cat) => {
          const item = state.byGroup?.[cat.groupId];
          return {
            groupId: cat.groupId,
            title: cat.name,
            problemStatement: item?.problemStatement ?? cat.name,
            steps: item?.steps ?? [
              { id: `${cat.groupId}-why-1`, question: 'ทำไม? (ขั้นที่ 1)', answer: '' },
            ],
          };
        })
      : [
          {
            groupId: 'default',
            title: state.problemStatement || 'ปัญหาหลัก',
            problemStatement: state.problemStatement,
            steps: state.steps,
          },
        ];

  const updateEntry = (
    groupId: string,
    updater: (prev: { problemStatement: string; steps: FiveWhysStepItem[] }) => {
      problemStatement: string;
      steps: FiveWhysStepItem[];
    },
  ) => {
    if (groupId === 'default' && !state.byGroup) {
      const next = updater({ problemStatement: state.problemStatement, steps: state.steps });
      onChange({ ...state, ...next });
      return;
    }

    const currentEntry = state.byGroup?.[groupId] ?? {
      problemStatement: state.problemStatement,
      steps: state.steps,
    };
    const updatedEntry = updater(currentEntry);
    const nextByGroup = {
      ...(state.byGroup ?? {}),
      [groupId]: updatedEntry,
    };
    const firstGroupId = entries[0]?.groupId;
    const firstEntry = firstGroupId ? nextByGroup[firstGroupId] : undefined;

    onChange({
      problemStatement: firstEntry?.problemStatement ?? updatedEntry.problemStatement,
      steps: firstEntry?.steps ?? updatedEntry.steps,
      byGroup: nextByGroup,
    });
  };

  const toggleCollapse = (groupId: string) => {
    setCollapsed((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  return (
    <div className="stack" data-testid="five-whys-waterfall">
      {entries.map((entry, entryIdx) => {
        const isFirst = entryIdx === 0;
        const isCollapsed = Boolean(collapsed[entry.groupId]);
        const answeredCount = entry.steps.filter((s) => s.answer.trim().length > 0).length;

        return (
          <div
            key={entry.groupId}
            className="fishbone-card"
            data-testid={`five-whys-card-${entry.groupId}`}
          >
            <div className="fishbone-banner">
              <button
                type="button"
                className="fishbone-banner-toggle"
                aria-expanded={!isCollapsed}
                data-testid={`five-whys-toggle-${entry.groupId}`}
                onClick={() => {
                  toggleCollapse(entry.groupId);
                }}
              >
                <span className="fishbone-banner-caret" aria-hidden="true">
                  {isCollapsed ? '▶' : '▼'}
                </span>
                <span className="fishbone-banner-title">
                  {flowCode ? `${flowCode}: ` : ''}
                  {entry.title} — วิเคราะห์สาเหตุราก (5 Whys)
                  {entries.length > 1 ? ` (${String(entryIdx + 1)}/${String(entries.length)})` : ''}
                </span>
              </button>
              <span className="fishbone-banner-count">
                {entry.steps.length} ขั้น · {answeredCount} คำตอบ
              </span>
            </div>

            {!isCollapsed && (
              <div className="five-whys-scroll">
                <div className="five-whys-canvas">
                  {/* Top Problem Banner */}
                  <div
                    className="five-whys-problem-banner"
                    data-testid={isFirst ? 'five-whys-problem-banner' : `five-whys-problem-banner-${entry.groupId}`}
                  >
                    <span className="five-whys-problem-tag">Problem</span>
                    <input
                      type="text"
                      className="five-whys-problem-input"
                      aria-label={`ข้อความปัญหาหลัก (${entry.title})`}
                      data-testid={isFirst ? 'five-whys-problem-input' : `five-whys-problem-input-${entry.groupId}`}
                      value={entry.problemStatement}
                      disabled={!canEdit}
                      placeholder="ระบุปัญหาที่ต้องการวิเคราะห์ด้วย 5 Whys…"
                      onChange={(e) => {
                        updateEntry(entry.groupId, (prev) => ({
                          ...prev,
                          problemStatement: e.target.value,
                        }));
                      }}
                    />
                  </div>

                  {/* Stepped Chevron Rows */}
                  <ol className="five-whys-steps" aria-label={`ลำดับคำถาม 5 Whys (${entry.title})`}>
                    {entry.steps.map((step, index) => (
                      <li
                        key={step.id}
                        draggable={canEdit}
                        className={`five-whys-row${overStep?.groupId === entry.groupId && overStep.index === index && dragStep?.index !== index ? ' row-drop-target' : ''}`}
                        style={{ marginLeft: `${String(Math.min(index, 8) * 1.75)}rem` }}
                        data-testid={
                          isFirst
                            ? `five-whys-step-${String(index + 1)}`
                            : `five-whys-step-${entry.groupId}-${String(index + 1)}`
                        }
                        onDragStart={(e) => {
                          if (!canEdit) return;
                          setDragStep({ groupId: entry.groupId, index });
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(index));
                        }}
                        onDragOver={(e) => {
                          if (!canEdit || dragStep?.groupId !== entry.groupId) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setOverStep({ groupId: entry.groupId, index });
                        }}
                        onDragLeave={() => {
                          setOverStep((prev) =>
                            prev?.groupId === entry.groupId && prev.index === index ? null : prev,
                          );
                        }}
                        onDrop={(e) => {
                          if (!canEdit || dragStep?.groupId !== entry.groupId) return;
                          e.preventDefault();
                          const from = dragStep.index;
                          if (from !== index) {
                            updateEntry(entry.groupId, (prev) => ({
                              ...prev,
                              steps: reorderList(prev.steps, from, index),
                            }));
                          }
                          setDragStep(null);
                          setOverStep(null);
                        }}
                        onDragEnd={() => {
                          setDragStep(null);
                          setOverStep(null);
                        }}
                      >
                        <div className="five-whys-chevron-badge" aria-hidden="true">
                          {canEdit && (
                            <span
                              className="row-drag-handle"
                              title="ลากเพื่อสลับลำดับขั้น"
                              data-testid={
                                isFirst
                                  ? `five-whys-drag-${String(index + 1)}`
                                  : `five-whys-drag-${entry.groupId}-${String(index + 1)}`
                              }
                            >
                              ⋮⋮
                            </span>
                          )}
                          <span className="five-whys-step-num">{index + 1}</span>
                          <span className="five-whys-step-label">Why?</span>
                        </div>
                        <div className="five-whys-chevron-panel">
                          <textarea
                            className="five-whys-answer-input"
                            rows={2}
                            aria-label={`คำตอบของ ${String(index + 1)} Why? (${entry.title})`}
                            data-testid={
                              isFirst
                                ? `five-whys-answer-${String(index + 1)}`
                                : `five-whys-answer-${entry.groupId}-${String(index + 1)}`
                            }
                            value={step.answer}
                            disabled={!canEdit}
                            placeholder={`ระบุคำตอบสำหรับ Why ที่ ${String(index + 1)}…`}
                            onChange={(e) => {
                              updateEntry(entry.groupId, (prev) => ({
                                ...prev,
                                steps: prev.steps.map((s, i) =>
                                  i === index ? { ...s, answer: e.target.value } : s,
                                ),
                              }));
                            }}
                          />
                          {canEdit && entry.steps.length > 1 && (
                            <button
                              type="button"
                              className="five-whys-remove-btn"
                              data-testid={
                                isFirst
                                  ? `five-whys-remove-${String(index + 1)}`
                                  : `five-whys-remove-${entry.groupId}-${String(index + 1)}`
                              }
                              aria-label={`ลบ Why ขั้นที่ ${String(index + 1)}`}
                              title="ลบขั้นนี้"
                              onClick={() => {
                                updateEntry(entry.groupId, (prev) => ({
                                  ...prev,
                                  steps: prev.steps.filter((_, i) => i !== index),
                                }));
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
                        data-testid={isFirst ? 'five-whys-add-next' : `five-whys-add-next-${entry.groupId}`}
                        onClick={() => {
                          updateEntry(entry.groupId, (prev) => {
                            const nextNum = prev.steps.length + 1;
                            return {
                              ...prev,
                              steps: [
                                ...prev.steps,
                                {
                                  id: `${entry.groupId}-why-${String(Date.now())}-${String(nextNum)}`,
                                  question: `ทำไม? (ขั้นที่ ${String(nextNum)})`,
                                  answer: '',
                                },
                              ],
                            };
                          });
                        }}
                      >
                        + เพิ่ม Why ขั้นถัดไป (+ Add Next Why)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
