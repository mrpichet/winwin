import { useState } from 'react';
import { TrashIcon } from '../../../../components/TrashIcon';
import { reorderList } from '../../../../lib/listUtils';
import { ActionProposalLinks } from '../../components/ActionProposalLinks';
import { nextActionProposalId } from '../../fmeaUtils';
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

export interface CarSummaryDetailTableProps {
  flowId: string;
  testIdPrefix: string;
  defaultTopic: string;
  defaultActionLevel: SummaryActionLevel;
  rows: readonly CarSummaryDetailRow[];
  existingActionProposals?: readonly string[];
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
  existingActionProposals,
  canEdit,
  onChange,
}: CarSummaryDetailTableProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const reorderRows = (from: number, to: number) => {
    if (from === to) return;
    onChange(reorderList(rows, from, to));
  };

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
    const code = nextActionProposalId([
      ...rows.map((r) => r.actionProposals),
      existingActionProposals,
    ]);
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
                  <tr
                    key={row.id}
                    draggable={canEdit}
                    className={overIdx === idx && dragIdx !== idx ? 'row-drop-target' : undefined}
                    data-testid={`${testIdPrefix}-summary-row-${String(idx)}`}
                    onDragStart={(e) => {
                      if (!canEdit) return;
                      setDragIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragOver={(e) => {
                      if (!canEdit) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setOverIdx(idx);
                    }}
                    onDragLeave={() => {
                      setOverIdx((prev) => (prev === idx ? null : prev));
                    }}
                    onDrop={(e) => {
                      if (!canEdit) return;
                      e.preventDefault();
                      const from = dragIdx ?? Number(e.dataTransfer.getData('text/plain'));
                      if (Number.isInteger(from)) reorderRows(from, idx);
                      setDragIdx(null);
                      setOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragIdx(null);
                      setOverIdx(null);
                    }}
                  >
                    <td className="num">
                      <span className="row-no-with-handle">
                        {canEdit && (
                          <span
                            className="row-drag-handle"
                            title="ลากเพื่อสลับลำดับแถว"
                            aria-hidden="true"
                            data-testid={`${testIdPrefix}-summary-drag-${String(idx)}`}
                          >
                            ⋮⋮
                          </span>
                        )}
                        <strong>{idx + 1}</strong>
                      </span>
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
                      <ActionProposalLinks
                        flowId={flowId}
                        actionProposals={aps}
                        canEdit={canEdit}
                        linkTestIdPrefix={`${testIdPrefix}-summary-ap-link-${String(idx)}`}
                        addTestId={`${testIdPrefix}-summary-add-ap-${String(idx)}`}
                        onAdd={() => {
                          addActionProposal(idx);
                        }}
                        onRemove={(ap) => {
                          removeActionProposal(idx, ap);
                        }}
                      />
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
                          <TrashIcon />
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
