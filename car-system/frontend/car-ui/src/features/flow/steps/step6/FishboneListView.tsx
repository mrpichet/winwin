import type { FishboneDiagramState } from './types';

export interface FishboneListViewProps {
  groupId: string;
  diagram: FishboneDiagramState;
  canEdit: boolean;
  onUpdateSubCause: (branchId: string, causeId: string, text: string) => void;
  onToggleHighlight: (branchId: string, causeId: string) => void;
  onDeleteSubCause: (branchId: string, causeId: string) => void;
}

/**
 * มุมมองรายการ (List View fallback) ของแผนผังก้างปลา (Fishbone 6M).
 */
export function FishboneListView({
  groupId,
  diagram,
  canEdit,
  onUpdateSubCause,
  onToggleHighlight,
  onDeleteSubCause,
}: FishboneListViewProps) {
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
              {branch.causes.map((sub) => (
                <li
                  key={sub.id}
                  className={`fishbone-list-row${sub.highlighted ? ' is-highlighted' : ''}`}
                >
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
