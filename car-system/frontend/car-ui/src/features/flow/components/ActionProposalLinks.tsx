import { Link } from 'react-router';

export interface ActionProposalLinksProps {
  flowId: string;
  actionProposals: readonly string[];
  canEdit: boolean;
  onAdd: () => void;
  onRemove: (apId: string) => void;
  linkTestIdPrefix: string;
  addTestId: string;
}

/**
 * ชุดลิงก์ Action Proposal (AP#01, AP#02, ...) พร้อมปุ่ม "+ Add AP" ที่ใช้ร่วมกันใน
 * ตาราง FMEA และ Detail Summary Table ของ Fishbone / 5 Whys.
 */
export function ActionProposalLinks({
  flowId,
  actionProposals,
  canEdit,
  onAdd,
  onRemove,
  linkTestIdPrefix,
  addTestId,
}: ActionProposalLinksProps) {
  return (
    <div className="fmea-ap-list">
      {actionProposals.map((ap) => (
        <span key={ap} className="fmea-ap-chip">
          <Link
            to={`/flows/${encodeURIComponent(flowId)}/action-proposals/${encodeURIComponent(ap)}`}
            className="fmea-ap-link"
            data-testid={`${linkTestIdPrefix}-${ap}`}
          >
            {ap}
          </Link>
          {canEdit && (
            <button
              type="button"
              className="fmea-ap-remove"
              aria-label={`ยกเลิกการผูก ${ap}`}
              title="ยกเลิกการผูก"
              onClick={() => {
                onRemove(ap);
              }}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {canEdit && (
        <button
          type="button"
          className="btn-link fmea-add-ap-btn"
          data-testid={addTestId}
          onClick={onAdd}
        >
          + Add AP
        </button>
      )}
    </div>
  );
}
