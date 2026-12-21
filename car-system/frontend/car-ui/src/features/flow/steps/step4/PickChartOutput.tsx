import { useState, type DragEvent } from 'react';
import { formatNumber } from '../../../../lib/format';
import {
  loadPickAssignments,
  savePickAssignments,
  type PickAssignmentsMap,
  type PickQuadrant,
} from './step4Storage';
import type { PreviewScoreRow, TechniqueOutputProps } from './types';

interface QuadrantDef {
  id: PickQuadrant;
  label: string;
  hint: string;
  priority?: boolean;
}

/**
 * ลำดับ 2×2 Matrix:
 * แถวบน (High Impact): Implement (Low Effort) | Challenge (High Effort)
 * แถวล่าง (Low Impact): Possible (Low Effort)  | Kill (High Effort)
 */
const QUADRANTS: readonly QuadrantDef[] = [
  { id: 'IMPLEMENT', label: 'Implement', hint: 'High Impact · Low Effort', priority: true },
  { id: 'CHALLENGE', label: 'Challenge', hint: 'High Impact · High Effort' },
  { id: 'POSSIBLE', label: 'Possible', hint: 'Low Impact · Low Effort' },
  { id: 'KILL', label: 'Kill', hint: 'Low Impact · High Effort' },
] as const;

type DropTarget = PickQuadrant | 'UNASSIGNED';

function PickCategoryChip({
  row,
  assignedQuadrant,
  canEdit,
  onAssign,
  onDragStart,
}: {
  row: PreviewScoreRow;
  assignedQuadrant: PickQuadrant | null;
  canEdit: boolean;
  onAssign: (groupId: string, target: DropTarget) => void;
  onDragStart: (event: DragEvent<HTMLDivElement>, groupId: string) => void;
}) {
  return (
    <div
      className="pick-chip"
      draggable={canEdit}
      data-testid={`pick-chip-${row.id}`}
      onDragStart={(e) => {
        onDragStart(e, row.id);
      }}
    >
      <div className="pick-chip-info">
        <span className="pick-chip-name">{row.name}</span>
        <span className="pick-chip-meta">
          Score {formatNumber(row.score)} · ความถี่ {row.frequency}
        </span>
      </div>
      {canEdit && (
        <select
          className="pick-chip-select"
          aria-label={`ย้ายหมวด ${row.name} ไปยังช่อง Pick chart`}
          data-testid={`pick-select-${row.id}`}
          value={assignedQuadrant ?? 'UNASSIGNED'}
          onChange={(e) => {
            onAssign(row.id, e.target.value as DropTarget);
          }}
        >
          <option value="UNASSIGNED">ยังไม่จัดวาง</option>
          {QUADRANTS.map((q) => (
            <option key={q.id} value={q.id}>
              {q.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

/**
 * ส่วนแสดงผลเทคนิค Pick chart (Interactive 2×2 Impact vs. Effort Matrix) ในขั้นที่ 4.
 * รองรับ Drag & Drop และ Dropdown fallback พร้อมบันทึกตำแหน่งแยกตาม flowId.
 * @param props ข้อมูล flow และคะแนนแต่ละกลุ่ม
 * @returns JSX
 */
export function PickChartOutput({ flow, scores }: TechniqueOutputProps) {
  const [assignments, setAssignments] = useState<PickAssignmentsMap>(() => loadPickAssignments(flow.id));
  const [dragOverTarget, setDragOverTarget] = useState<DropTarget | null>(null);

  const assignCategory = (groupId: string, target: DropTarget) => {
    setAssignments((prev) => {
      const next: PickAssignmentsMap =
        target === 'UNASSIGNED'
          ? Object.fromEntries(Object.entries(prev).filter(([key]) => key !== groupId))
          : { ...prev, [groupId]: target };
      savePickAssignments(flow.id, next);
      return next;
    });
  };

  const handleDragStart = (event: DragEvent<HTMLDivElement>, groupId: string) => {
    event.dataTransfer.setData('text/plain', groupId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (event: DragEvent<HTMLElement>, target: DropTarget) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverTarget !== target) setDragOverTarget(target);
  };

  const handleDrop = (event: DragEvent<HTMLElement>, target: DropTarget) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    const groupId = event.dataTransfer.getData('text/plain');
    setDragOverTarget(null);
    if (groupId && scores.some((row) => row.id === groupId)) {
      assignCategory(groupId, target);
    }
  };

  const unassignedRows = scores.filter((row) => !assignments[row.id]);
  const implementCount = scores.filter((row) => assignments[row.id] === 'IMPLEMENT').length;
  const challengeCount = scores.filter((row) => assignments[row.id] === 'CHALLENGE').length;

  return (
    <section className="card technique-output-card" aria-labelledby="output-pick-h" data-testid="technique-output-PICK_CHART">
      <header className="technique-output-head">
        <div>
          <h3 id="output-pick-h">Pick chart</h3>
          <p className="muted">
            Impact vs. Effort Matrix — ลากหมวดปัญหาไปวางในช่องที่ต้องการ หรือเลือกจากรายการด้านข้าง ({scores.length - unassignedRows.length}/{scores.length} หมวดที่จัดวางแล้ว)
          </p>
        </div>
        <div className="button-row">
          <span className="technique-badge" data-testid="pick-priority-count">
            Priority: Implement {implementCount} · Challenge {challengeCount}
          </span>
        </div>
      </header>

      <div className="pick-matrix-shell">
        <div className="pick-y-axis" aria-hidden="true">
          <span>High</span>
          <span className="pick-axis-title">Impact</span>
          <span>Low</span>
        </div>

        <div className="pick-matrix-main">
          <div className="pick-matrix-grid" role="region" aria-label="Pick chart 2x2 Impact vs Effort Matrix">
            {QUADRANTS.map((q) => {
              const items = scores.filter((row) => assignments[row.id] === q.id);
              const isDropTarget = dragOverTarget === q.id;
              return (
                <div
                  key={q.id}
                  className={`pick-quadrant${q.priority ? ' pick-quadrant-priority' : ''}${isDropTarget ? ' pick-drop-active' : ''}`}
                  data-testid={`pick-quadrant-${q.id.toLowerCase()}`}
                  onDragOver={(e) => {
                    handleDragOver(e, q.id);
                  }}
                  onDragLeave={() => {
                    setDragOverTarget((curr) => (curr === q.id ? null : curr));
                  }}
                  onDrop={(e) => {
                    handleDrop(e, q.id);
                  }}
                >
                  <div className="pick-quadrant-head">
                    <strong>{q.label}</strong>
                    <span className="muted">{q.hint}</span>
                  </div>
                  <div className="pick-quadrant-items">
                    {items.length > 0 ? (
                      items.map((row) => (
                        <PickCategoryChip
                          key={row.id}
                          row={row}
                          assignedQuadrant={q.id}
                          canEdit={flow.canEdit}
                          onAssign={assignCategory}
                          onDragStart={handleDragStart}
                        />
                      ))
                    ) : (
                      <p className="hint">วางหมวดปัญหาที่นี่</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pick-x-axis" aria-hidden="true">
            <span>Low</span>
            <span className="pick-axis-title">Effort</span>
            <span>High</span>
          </div>
        </div>
      </div>

      <div
        className={`pick-unassigned-tray${dragOverTarget === 'UNASSIGNED' ? ' pick-drop-active' : ''}`}
        data-testid="pick-unassigned-tray"
        onDragOver={(e) => {
          handleDragOver(e, 'UNASSIGNED');
        }}
        onDragLeave={() => {
          setDragOverTarget((curr) => (curr === 'UNASSIGNED' ? null : curr));
        }}
        onDrop={(e) => {
          handleDrop(e, 'UNASSIGNED');
        }}
      >
        <div className="pick-unassigned-head">
          <strong>Unassigned ({unassignedRows.length})</strong>
          <span className="muted">ลากกลับที่นี่เพื่อยกเลิกการจัดวาง</span>
        </div>
        {unassignedRows.length > 0 ? (
          <div className="pick-chip-list">
            {unassignedRows.map((row) => (
              <PickCategoryChip
                key={row.id}
                row={row}
                assignedQuadrant={null}
                canEdit={flow.canEdit}
                onAssign={assignCategory}
                onDragStart={handleDragStart}
              />
            ))}
          </div>
        ) : (
          <p className="hint">จัดวางครบทุกหมวดปัญหาแล้ว</p>
        )}
      </div>
    </section>
  );
}
