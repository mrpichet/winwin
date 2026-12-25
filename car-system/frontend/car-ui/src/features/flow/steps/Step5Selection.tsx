import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { saveSelection } from '../../../api/flowApi';
import type { CategoryScore } from '../../../api/flowTypes';
import { formatNumber } from '../../../lib/format';
import { reorderList } from '../../../lib/listUtils';
import { getTechniqueOption, type AnalysisTechnique } from '../analysisTechniques';
import { hasErrors, validateSelection } from '../flowValidation';
import { StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';
import { useAutoSave } from '../useAutoSave';
import {
  loadFmeaScores,
  loadPickAssignments,
  loadPrimaryTechnique,
  type PickQuadrant,
} from './step4/step4Storage';

const QUADRANT_PRIORITY: Record<PickQuadrant, number> = {
  IMPLEMENT: 0,
  CHALLENGE: 1,
  POSSIBLE: 2,
  KILL: 3,
};

const QUADRANT_LABEL: Record<PickQuadrant, string> = {
  IMPLEMENT: 'Implement',
  CHALLENGE: 'Challenge',
  POSSIBLE: 'Possible',
  KILL: 'Kill',
};

export interface Step5SelectionProps extends StepProps {
  primaryTechnique?: AnalysisTechnique | null;
}

/**
 * จัดลำดับหมวดปัญหาตามเทคนิคหลักที่ผู้ใช้เลือกมาจากขั้นที่ 4.
 */
function rankScoresByTechnique(
  flowId: string,
  scores: readonly CategoryScore[],
  technique: AnalysisTechnique | null,
): { ranked: CategoryScore[]; metricLabel: string; metricValue: (s: CategoryScore) => string } {
  if (technique === 'HISTOGRAM') {
    const ranked = [...scores].sort((a, b) => b.frequency - a.frequency || b.score - a.score);
    return { ranked, metricLabel: 'ความถี่ (Histogram)', metricValue: (s) => String(s.frequency) };
  }
  if (technique === 'FMEA') {
    const fmea = loadFmeaScores(flowId);
    const rpnOf = (id: string) => {
      const e = fmea[id];
      return e && e.severity !== null && e.occurrence !== null && e.detection !== null
        ? e.severity * e.occurrence * e.detection
        : null;
    };
    const ranked = [...scores].sort((a, b) => (rpnOf(b.groupId) ?? -1) - (rpnOf(a.groupId) ?? -1) || b.score - a.score);
    return {
      ranked,
      metricLabel: 'RPN (FMEA)',
      metricValue: (s) => {
        const rpn = rpnOf(s.groupId);
        return rpn !== null ? String(rpn) : '—';
      },
    };
  }
  if (technique === 'PICK_CHART') {
    const picks = loadPickAssignments(flowId);
    const rankOf = (id: string) => {
      const q = picks[id];
      return q ? QUADRANT_PRIORITY[q] : 4;
    };
    const ranked = [...scores].sort((a, b) => rankOf(a.groupId) - rankOf(b.groupId) || b.score - a.score);
    return {
      ranked,
      metricLabel: 'Pick Quadrant',
      metricValue: (s) => {
        const q = picks[s.groupId];
        return q ? QUADRANT_LABEL[q] : 'ยังไม่จัดวาง';
      },
    };
  }
  const ranked = [...scores].sort((a, b) => b.score - a.score);
  return { ranked, metricLabel: 'Score (Pareto)', metricValue: (s) => formatNumber(s.score) };
}

/**
 * ขั้นที่ 5: เลือกปัญหาที่จะแก้ — รับผลลัพธ์จากเทคนิคหลักในขั้นที่ 4, ลากวางเพื่อจัดลำดับ (Drag & Drop) และลบรายการได้.
 * @param props ข้อมูลขั้นและเทคนิคหลักที่เลือกในขั้นที่ 4
 * @returns JSX
 */
export function Step5Selection({ flow, primaryTechnique: propPrimary, onSaved, onAutoSaved, onBack }: Step5SelectionProps) {
  const activeTechnique = propPrimary !== undefined ? propPrimary : loadPrimaryTechnique(flow.id);
  const rawScores = flow.analysis?.scores ?? [];
  const { ranked: scores, metricLabel, metricValue } = useMemo(
    () => rankScoresByTechnique(flow.id, rawScores, activeTechnique),
    [flow.id, rawScores, activeTechnique],
  );

  const firstRanked = scores[0];
  const recommended = flow.analysis?.recommendedGroupId ?? firstRanked?.groupId ?? null;
  const savedGroupIds = flow.selection?.groupIds ?? [];
  const initialGroupIds = savedGroupIds.length > 0
    ? savedGroupIds
    : flow.selection?.groupId
      ? [flow.selection.groupId]
      : firstRanked
        ? [firstRanked.groupId]
        : recommended
          ? [recommended]
          : [];

  const [groupIds, setGroupIds] = useState<string[]>(initialGroupIds);
  const [reason, setReason] = useState<string>(flow.selection?.reason ?? '');
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const versionRef = useRef(flow.version);
  useEffect(() => {
    versionRef.current = flow.version;
  }, [flow.version]);
  const { busy, errors, run } = useStepSave();

  const differs = !(groupIds.length === 1 && groupIds[0] === recommended);

  const autoSave = useAutoSave<{ groupIds: string[]; reason: string }>({
    enabled: flow.canEdit,
    debounceMs: 600,
    onSave: async (payload) => {
      const payloadDiffers = !(payload.groupIds.length === 1 && payload.groupIds[0] === recommended);
      const r = payloadDiffers ? payload.reason.trim() : '';
      if (hasErrors(validateSelection(payload.groupIds, r, recommended))) return;
      const saved = await saveSelection(flow.id, versionRef.current, payload.groupIds, r || null);
      versionRef.current = saved.version;
      onAutoSaved?.(saved);
    },
  });

  const toggle = (id: string, checked: boolean) => {
    setGroupIds((current) => {
      const next = checked ? [...current, id] : current.filter((value) => value !== id);
      autoSave.saveNow({ groupIds: next, reason });
      return next;
    });
  };

  const removeFromPriority = (id: string) => {
    setGroupIds((current) => {
      const next = current.filter((value) => value !== id);
      autoSave.saveNow({ groupIds: next, reason });
      return next;
    });
  };

  const reorder = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setGroupIds((current) => {
      const next = reorderList(current, fromIndex, toIndex);
      if (next !== current) autoSave.saveNow({ groupIds: next, reason });
      return next;
    });
  };

  const handleDragStart = (event: DragEvent<HTMLTableRowElement>, index: number) => {
    if (!flow.canEdit) return;
    event.dataTransfer.setData('text/plain', String(index));
    event.dataTransfer.effectAllowed = 'move';
    setDraggingIndex(index);
  };

  const handleDragOver = (event: DragEvent<HTMLTableRowElement>, index: number) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) setDragOverIndex(index);
  };

  const handleDrop = (event: DragEvent<HTMLTableRowElement>, targetIndex: number) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    const raw = event.dataTransfer.getData('text/plain');
    const fromIndex = raw !== '' ? Number(raw) : draggingIndex;
    setDraggingIndex(null);
    setDragOverIndex(null);
    if (fromIndex !== null && Number.isInteger(fromIndex)) {
      reorder(fromIndex, targetIndex);
    }
  };

  const handleDragEnd = () => {
    setDraggingIndex(null);
    setDragOverIndex(null);
  };

  const submit = async () => {
    await autoSave.flush();
    const r = differs ? reason.trim() : '';
    const saved = await run(validateSelection(groupIds, r, recommended), () =>
      saveSelection(flow.id, versionRef.current, groupIds, r || null),
    );
    if (saved) {
      versionRef.current = saved.version;
      onSaved(saved, true);
    }
  };

  const handleBack = async () => {
    await autoSave.flush();
    onBack();
  };

  return (
    <section className="flow-step" aria-labelledby="step5-h" data-testid="step5">
      <h2 id="step5-h">ขั้นตอนที่ 1.4 : เลือกปัญหาที่จะแก้ (Select Problems)</h2>

      {activeTechnique && (
        <p className="banner" data-testid="step5-primary-technique">
          <strong>ผลลัพธ์ที่ใช้จากขั้นที่ 4: </strong>
          {getTechniqueOption(activeTechnique).label} ({getTechniqueOption(activeTechnique).description})
        </p>
      )}

      {flow.analysis?.recommendationReason && (
        <p className="banner">
          <strong>ผลวิเคราะห์แนะนำ: </strong>
          {flow.analysis.recommendationReason}
        </p>
      )}

      <StepErrors errors={errors} keys={['step']} />

      <fieldset disabled={!flow.canEdit} className="stack">
        <fieldset className="stack" aria-describedby={errors.groupIds || errors.groupId ? 'sel-err' : undefined}>
          <legend>เลือกหมวดปัญหาที่จะแก้ (เรียงตามผลลัพธ์ที่เลือกในขั้นที่ 4)</legend>
          <div className="table-wrap">
            <table className="table table-compact selection-table" data-testid="selection-table">
              <caption className="visually-hidden">เลือกหมวดปัญหาที่จะแก้</caption>
              <thead>
                <tr>
                  <th scope="col">เลือก</th>
                  <th scope="col">หมวดปัญหา</th>
                  <th scope="col" className="num">ความถี่</th>
                  <th scope="col" className="num">น้ำหนัก</th>
                  <th scope="col" className="num">{metricLabel}</th>
                  <th scope="col">ผลวิเคราะห์</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((s) => (
                  <tr key={s.groupId}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`เลือก ${s.name}`}
                        data-testid={`select-${s.groupId}`}
                        checked={groupIds.includes(s.groupId)}
                        onChange={(e) => {
                          toggle(s.groupId, e.target.checked);
                        }}
                      />
                    </td>
                    <td><strong>{s.name}</strong></td>
                    <td className="num">{s.frequency}</td>
                    <td className="num">{formatNumber(s.weight)}</td>
                    <td className="num">{metricValue(s)}</td>
                    <td>{s.groupId === recommended ? <span className="badge badge-success">แนะนำ</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {groupIds.length > 0 && (
            <div className="selection-order" aria-label="ลำดับการแก้ไข">
              <div className="section-head">
                <strong>ลำดับการแก้ไข (ลากวางเพื่อสลับลำดับ)</strong>
              </div>
              <div className="table-wrap">
                <table className="table table-compact selection-order-table" data-testid="selection-order-table">
                  <caption className="visually-hidden">ลำดับการแก้ไขหมวดปัญหา</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="drag-col"><span className="visually-hidden">ลาก</span></th>
                      <th scope="col" className="num">ลำดับ</th>
                      <th scope="col">หมวดปัญหา</th>
                      <th scope="col" className="flow-action-cell">ลบ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupIds.map((id, index) => {
                      const selected = scores.find((score) => score.groupId === id);
                      const label = selected?.name ?? id;
                      const isDragging = draggingIndex === index;
                      const isDragOver = dragOverIndex === index && draggingIndex !== index;
                      return (
                        <tr
                          key={id}
                          draggable={flow.canEdit}
                          className={`priority-row${isDragging ? ' priority-row-dragging' : ''}${isDragOver ? ' priority-row-over' : ''}`}
                          data-testid={`priority-row-${id}`}
                          onDragStart={(e) => { handleDragStart(e, index); }}
                          onDragOver={(e) => { handleDragOver(e, index); }}
                          onDrop={(e) => { handleDrop(e, index); }}
                          onDragEnd={handleDragEnd}
                        >
                          <td className="drag-col">
                            <span className="priority-drag-handle" aria-hidden="true" title="ลากเพื่อเปลี่ยนลำดับ">
                              ⋮⋮
                            </span>
                          </td>
                          <td className="num" data-testid={`priority-rank-${id}`}>
                            <strong>{index + 1}</strong>
                          </td>
                          <td>{label}</td>
                          <td className="flow-action-cell">
                            <button
                              type="button"
                              className="priority-delete-btn"
                              data-testid={`remove-priority-${id}`}
                              aria-label={`ลบ ${label} ออกจากลำดับการแก้ไข`}
                              title="ลบออกจากลำดับการแก้ไข"
                              onClick={() => {
                                removeFromPriority(id);
                              }}
                            >
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M3 6h18" />
                                <path d="M8 6V4h8v2m3 0-1 14H6L5 6" />
                                <path d="M10 11v5m4-5v5" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(errors.groupIds || errors.groupId) && (
            <small id="sel-err" className="error-text">
              {errors.groupIds || errors.groupId}
            </small>
          )}
        </fieldset>

        {differs && (
          <label className={`field${errors.reason ? ' field-error' : ''}`}>
            <span>
              เหตุผลที่เลือกหลายหมวดหรือเลือกต่างจากผลวิเคราะห์<span aria-hidden="true" className="required"> *</span>
            </span>
            <textarea
              data-testid="selection-reason"
              rows={3}
              maxLength={2000}
              aria-required="true"
              aria-invalid={errors.reason ? true : undefined}
              aria-describedby={errors.reason ? 'reason-err' : undefined}
              value={reason}
              onChange={(e) => {
                const nextReason = e.target.value;
                setReason(nextReason);
                autoSave.scheduleDebounced({ groupIds, reason: nextReason });
              }}
            />
            {errors.reason && (
              <small id="reason-err" className="error-text">
                {errors.reason}
              </small>
            )}
          </label>
        )}
      </fieldset>

      <StepNav step={5} busy={busy} canEdit={flow.canEdit} onBack={() => { void handleBack(); }} onPrimary={() => { void submit(); }} />
    </section>
  );
}
