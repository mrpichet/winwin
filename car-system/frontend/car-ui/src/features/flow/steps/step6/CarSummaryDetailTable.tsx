import { Link } from 'react-router';
import type {
  CarSummaryDetailRow,
  SummaryActionLevel,
  SummaryActionStatus,
} from './step6Storage';

const ACTION_LEVELS: readonly SummaryActionLevel[] = ['Organization', 'Project', 'Product & Service'];
const ACTION_STATUSES: readonly { value: SummaryActionStatus; label: string }[] = [
  { value: 'Open', label: 'Open (รอดำเนินการ)' },
  { value: 'In Progress', label: 'In Progress (กำลังดำเนินการ)' },
  { value: 'Closed', label: 'Closed (เสร็จสิ้น)' },
];

function nextSummaryApCode(rows: readonly CarSummaryDetailRow[]): string {
  let max = 0;
  for (const row of rows) {
    for (const ap of row.actionProposals ?? []) {
      const m = /^AP#(\d+)$/i.exec(ap.trim());
      if (m?.[1]) {
        const n = Number(m[1]);
        if (n > max) max = n;
      }
    }
  }
  return `AP#${String(max + 1).padStart(2, '0')}`;
}

export interface CarSummaryDetailTableProps {
  flowId: string;
  testIdPrefix: string;
  defaultTopic: string;
  defaultActionLevel: SummaryActionLevel;
  rows: readonly CarSummaryDetailRow[];
  canEdit: boolean;
  onChange: (next: CarSummaryDetailRow[]) => void;
}

/**
 * ตารางสรุปรายละเอียดการวิเคราะห์สาเหตุ (Detail Summary Table) แสดงใต้ Fishbone (6M) และ 5 Whys
 * พร้อมคอลัมน์ Action Proposal (AP#XX + Add AP) เชื่อมโยงไปยังหน้ารายละเอียด Action Proposal.
 */
export function CarSummaryDetailTable({
  flowId,
  testIdPrefix,
  defaultTopic,
  defaultActionLevel,
  rows,
  canEdit,
  onChange,
}: CarSummaryDetailTableProps) {
  const patchRow = (index: number, patch: Partial<CarSummaryDetailRow>) => {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    onChange([
      ...rows,
      {
        id: `${testIdPrefix}-row-${String(Date.now())}-${String(rows.length + 1)}`,
        topic: defaultTopic,
        category: '',
        rootCause: '',
        solution: '',
        actionLevel: defaultActionLevel,
        actionProposals: [],
        actionStatus: 'Open',
        actionDate: '',
        owner: '',
      },
    ]);
  };

  const removeRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index));
  };

  const addActionProposal = (index: number) => {
    const current = rows[index];
    if (!current) return;
    const code = nextSummaryApCode(rows);
    patchRow(index, { actionProposals: [...(current.actionProposals ?? []), code] });
  };

  const removeActionProposal = (index: number, apCode: string) => {
    const current = rows[index];
    if (!current) return;
    patchRow(index, {
      actionProposals: (current.actionProposals ?? []).filter((a) => a !== apCode),
    });
  };

  return (
    <div className="summary-detail-section" data-testid={`${testIdPrefix}-summary-section`}>
      <div className="section-head">
        <div>
          <h4>ตารางสรุปข้อมูลวิเคราะห์สาเหตุของปัญหา (Detail Summary)</h4>
          <p className="muted">สรุปสาเหตุราก แนวทางแก้ไข Action Proposal และติดตามสถานะการดำเนินการ</p>
        </div>
        {canEdit && (
          <button
            type="button"
            className="btn btn-secondary"
            data-testid={`${testIdPrefix}-summary-add`}
            onClick={addRow}
          >
            + เพิ่มรายการ
          </button>
        )}
      </div>

      <div className="table-wrap fmea-grouped-wrap" data-testid={`${testIdPrefix}-summary-wrap`}>
        <table className="table table-compact summary-detail-table" data-testid={`${testIdPrefix}-summary-table`}>
          <caption className="visually-hidden">ตารางสรุปข้อมูลวิเคราะห์สาเหตุของปัญหาและติดตามสถานะ CAR</caption>
          <thead>
            <tr className="fmea-group-header-row">
              <th scope="colgroup" colSpan={7} className="summary-head-car">
                สรุปข้อมูลวิเคราะห์สาเหตุของปัญหา (CAR)
              </th>
              <th scope="colgroup" colSpan={canEdit ? 4 : 3} className="summary-head-track">
                ติดตามสถานะ CAR ต่อ กรณีที่เป็นการ Take action ได้ภายในโครงการ
              </th>
            </tr>
            <tr className="fmea-sub-header-row">
              <th scope="col" className="num fmea-col-no">No</th>
              <th scope="col">Problem/CAR Topic</th>
              <th scope="col">Category</th>
              <th scope="col">Root Cause</th>
              <th scope="col">Solution / Action</th>
              <th scope="col">Action Level</th>
              <th scope="col">Action Proposal</th>
              <th scope="col">Action Status</th>
              <th scope="col">Action Date</th>
              <th scope="col">Owner</th>
              {canEdit && (
                <th scope="col" className="flow-action-cell">
                  <span className="visually-hidden">ลบ</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 11 : 10} className="muted" style={{ textAlign: 'center', padding: '1rem' }}>
                  ยังไม่มีรายการ — กด “+ เพิ่มรายการ” เพื่อเพิ่มข้อมูลสรุป
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const aps = row.actionProposals ?? [];
                return (
                  <tr key={row.id} data-testid={`${testIdPrefix}-summary-row-${String(idx)}`}>
                    <td className="num">
                      <strong>{idx + 1}</strong>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="summary-cell-input"
                        aria-label={`Problem/CAR Topic แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-topic-${String(idx)}`}
                        value={row.topic}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { topic: e.target.value });
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="summary-cell-input"
                        aria-label={`Category แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-category-${String(idx)}`}
                        value={row.category}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { category: e.target.value });
                        }}
                      />
                    </td>
                    <td>
                      <textarea
                        rows={2}
                        className="fmea-cell-textarea"
                        aria-label={`Root Cause แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-cause-${String(idx)}`}
                        value={row.rootCause}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { rootCause: e.target.value });
                        }}
                      />
                    </td>
                    <td>
                      <textarea
                        rows={2}
                        className="fmea-cell-textarea"
                        aria-label={`Solution / Action แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-solution-${String(idx)}`}
                        value={row.solution}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { solution: e.target.value });
                        }}
                      />
                    </td>
                    <td>
                      <select
                        className="summary-cell-select"
                        aria-label={`Action Level แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-level-${String(idx)}`}
                        value={row.actionLevel}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { actionLevel: e.target.value as SummaryActionLevel });
                        }}
                      >
                        {ACTION_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="fmea-ap-list">
                        {aps.map((ap) => (
                          <span key={ap} className="fmea-ap-chip">
                            <Link
                              to={`/flows/${encodeURIComponent(flowId)}/action-proposals/${encodeURIComponent(ap)}`}
                              className="fmea-ap-link"
                              data-testid={`${testIdPrefix}-summary-ap-link-${String(idx)}-${ap}`}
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
                                  removeActionProposal(idx, ap);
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
                            data-testid={`${testIdPrefix}-summary-add-ap-${String(idx)}`}
                            onClick={() => {
                              addActionProposal(idx);
                            }}
                          >
                            + Add AP
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <select
                        className="summary-cell-select"
                        aria-label={`Action Status แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-status-${String(idx)}`}
                        value={row.actionStatus}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { actionStatus: e.target.value as SummaryActionStatus });
                        }}
                      >
                        {ACTION_STATUSES.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="date"
                        className="summary-cell-date"
                        aria-label={`Action Date แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-date-${String(idx)}`}
                        value={row.actionDate}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { actionDate: e.target.value });
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="summary-cell-input"
                        aria-label={`Owner แถวที่ ${String(idx + 1)}`}
                        data-testid={`${testIdPrefix}-summary-owner-${String(idx)}`}
                        value={row.owner}
                        placeholder="ผู้รับผิดชอบ"
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { owner: e.target.value });
                        }}
                      />
                    </td>
                    {canEdit && (
                      <td className="flow-action-cell">
                        <button
                          type="button"
                          className="priority-delete-btn"
                          data-testid={`${testIdPrefix}-summary-del-${String(idx)}`}
                          aria-label={`ลบแถวสรุปที่ ${String(idx + 1)}`}
                          title="ลบรายการนี้"
                          onClick={() => {
                            removeRow(idx);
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
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
