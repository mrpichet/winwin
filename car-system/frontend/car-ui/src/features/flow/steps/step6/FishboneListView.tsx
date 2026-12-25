import { useState } from 'react';
import type { FishboneDiagramState } from './types';

export interface FishboneListViewProps {
  groupId: string;
  diagram: FishboneDiagramState;
  canEdit: boolean;
  onUpdateSubCause: (branchId: string, causeId: string, text: string) => void;
  onToggleHighlight: (branchId: string, causeId: string) => void;
  onDeleteSubCause: (branchId: string, causeId: string) => void;
  onReorderSubCauses?: (branchId: string, fromIndex: number, toIndex: number) => void;
}

/**
 * มุมมองรายการ (List View fallback) ของแผนผังก้างปลา (Fishbone 6M) พร้อมลากสลับลำดับสาเหตุ (Drag & Drop).
 */
export function FishboneListView({
  groupId,
  diagram,
  canEdit,
  onUpdateSubCause,
  onToggleHighlight,
  onDeleteSubCause,
  onReorderSubCauses,
}: FishboneListViewProps) {
  const [dragCause, setDragCause] = useState<{ branchId: string; index: number } | null>(null);
  const [overCause, setOverCause] = useState<{ branchId: string; index: number } | null>(null);

  return (
    <div className="fishbone-list-fallback" data-testid={`fishbone-list-${groupId}`}>
      {diagram.branches.map((branch) => (
        <div key={branch.id} className="fishbone-list-group">
          <div className="fishbone-list-group-head">
            <strong>{branch.label}</strong>
            <span className="muted">{branch.causes.length} สาเหตุ</span>
          </div>
          {branch.causes.length === 0 ? (
            <p className="muted">ยังไม่มีสาเหตุในก้างนี้</p>
          ) : (
            <ul className="fishbone-list-items">
              {branch.causes.map((sub, idx) => (
                <li
                  key={sub.id}
                  draggable={canEdit}
                  className={`fishbone-list-row${sub.highlighted ? ' is-highlighted' : ''}${overCause?.branchId === branch.id && overCause.index === idx && dragCause?.index !== idx ? ' row-drop-target' : ''}`}
                  data-testid={`fishbone-list-row-${branch.id}-${String(idx)}`}
                  onDragStart={(e) => {
                    if (!canEdit) return;
                    setDragCause({ branchId: branch.id, index: idx });
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(idx));
                  }}
                  onDragOver={(e) => {
                    if (!canEdit || dragCause?.branchId !== branch.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setOverCause({ branchId: branch.id, index: idx });
                  }}
                  onDragLeave={() => {
                    setOverCause((prev) =>
                      prev?.branchId === branch.id && prev.index === idx ? null : prev,
                    );
                  }}
                  onDrop={(e) => {
                    if (!canEdit || dragCause?.branchId !== branch.id) return;
                    e.preventDefault();
                    if (dragCause.index !== idx) {
                      onReorderSubCauses?.(branch.id, dragCause.index, idx);
                    }
                    setDragCause(null);
                    setOverCause(null);
                  }}
                  onDragEnd={() => {
                    setDragCause(null);
                    setOverCause(null);
                  }}
                >
                  {canEdit && (
                    <span
                      className="row-drag-handle"
                      title="ลากเพื่อสลับลำดับสาเหตุ"
                      aria-hidden="true"
                    >
                      ⋮⋮
                    </span>
                  )}
                  <input
                    type="text"
                    value={sub.text}
                    disabled={!canEdit}
                    onChange={(e) => {
                      onUpdateSubCause(branch.id, sub.id, e.target.value);
                    }}
                  />
                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        onToggleHighlight(branch.id, sub.id);
                      }}
                    >
                      {sub.highlighted ? 'ยกเลิกสาเหตุราก' : 'เน้นสาเหตุราก'}
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      className="priority-delete-btn"
                      aria-label="ลบสาเหตุ"
                      onClick={() => {
                        onDeleteSubCause(branch.id, sub.id);
                      }}
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
