import { Link } from 'react-router';
import type { FmeaTableRow } from './step6Storage';

const SCALE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export interface FmeaGroupedTableSectionProps {
  flowId: string;
  rows: readonly FmeaTableRow[];
  canEdit: boolean;
  /** แสดงกลุ่มคอลัมน์ Preventive & Mitigation + Re-Calculate RPN เฉพาะเมื่อเลือก FMEA ในขั้นที่ 4 ด้วย */
  showPreventiveMitigation: boolean;
  onChange: (next: FmeaTableRow[]) => void;
}

function nextApCode(rows: readonly FmeaTableRow[]): string {
  let max = 0;
  for (const row of rows) {
    for (const ap of row.actionProposals) {
      const m = /^AP#(\d+)$/i.exec(ap.trim());
      if (m?.[1]) {
        const n = Number(m[1]);
        if (n > max) max = n;
      }
    }
  }
  return `AP#${String(max + 1).padStart(2, '0')}`;
}

function rpnRiskClass(rpn: number): 'high' | 'medium' | 'low' {
  if (rpn >= 100) return 'high';
  if (rpn >= 40) return 'medium';
  return 'low';
}

function parseNullableScale(raw: string): number | null {
  if (raw === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
}

/**
 * ตาราง FMEA แบบ 3-Row Nested Grouped Headers:
 * - Failure (5 cols)
 * - Root Cause (4 cols)
 * - Preventive & Mitigation (Preventive & Mitigation + Re-Calculate RPN [S, O, E] + RPN (S × O × E))
 */
export function FmeaGroupedTableSection({
  flowId,
  rows,
  canEdit,
  showPreventiveMitigation,
  onChange,
}: FmeaGroupedTableSectionProps) {
  const patchRow = (index: number, patch: Partial<FmeaTableRow>) => {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index));
  };

  const addActionProposal = (index: number) => {
    const code = nextApCode(rows);
    const current = rows[index];
    if (!current) return;
    patchRow(index, { actionProposals: [...current.actionProposals, code] });
  };

  const removeActionProposal = (index: number, apCode: string) => {
    const current = rows[index];
    if (!current) return;
    patchRow(index, { actionProposals: current.actionProposals.filter((a) => a !== apCode) });
  };

  if (rows.length === 0) {
    return (
      <p className="muted" data-testid="fmea-grouped-empty">
        ยังไม่มีรายการ FMEA — กด “ให้ระบบสร้างทั้งหมด” ด้านบน หรือ “+ เพิ่มรายการ”
      </p>
    );
  }

  const headerSpan = showPreventiveMitigation ? 2 : 1;

  return (
    <div className="table-wrap fmea-grouped-wrap" data-testid="fmea-grouped-table-wrap">
      <table
        className={`table table-compact fmea-grouped-table${showPreventiveMitigation ? '' : ' fmea-grouped-table-compact'}`}
        data-testid="fmea-grouped-table"
      >
        <caption className="visually-hidden">
          ตารางวิเคราะห์ FMEA แบบแบ่งกลุ่มหัวข้อ Failure, Root Cause{showPreventiveMitigation ? ' และ Preventive & Mitigation พร้อม Re-Calculate RPN' : ''}
        </caption>
        <thead>
          {/* Row 1: Top-Level Group Headers */}
          <tr className="fmea-group-header-row">
            <th scope="colgroup" colSpan={5} className="fmea-head-failure">
              Failure
            </th>
            <th scope="colgroup" colSpan={showPreventiveMitigation || !canEdit ? 4 : 5} className="fmea-head-root-cause">
              Root Cause
            </th>
            {showPreventiveMitigation && (
              <th
                scope="colgroup"
                colSpan={canEdit ? 6 : 5}
                className="fmea-head-preventive"
                data-testid="fmea-head-preventive"
              >
                Preventive &amp; Mitigation
              </th>
            )}
          </tr>

          {/* Row 2: Column Headers (+ Re-Calculate RPN Sub-Group when Preventive & Mitigation is shown) */}
          <tr className="fmea-sub-header-row">
            <th scope="col" rowSpan={headerSpan} className="num fmea-col-no">No.</th>
            <th scope="col" rowSpan={headerSpan}>Process Step or Product Function</th>
            <th scope="col" rowSpan={headerSpan}>Potential Failure Mode (Failed Output or Service)</th>
            <th scope="col" rowSpan={headerSpan}>Effect of Potential Failure (Impact if it Occurs)</th>
            <th scope="col" rowSpan={headerSpan} className="num">Severity</th>
            <th scope="col" rowSpan={headerSpan}>Root Cause(s)</th>
            <th scope="col" rowSpan={headerSpan} className="num">Occurrence</th>
            <th scope="col" rowSpan={headerSpan} className="num">Escaping Detection</th>
            <th scope="col" rowSpan={headerSpan} className="num">RPN (S × O × D)</th>
            {showPreventiveMitigation && (
              <>
                <th scope="col" rowSpan={2}>Preventive &amp; Mitigation</th>
                <th scope="colgroup" colSpan={3} className="fmea-recalc-group-head">
                  Re-Calculate RPN
                </th>
                <th scope="col" rowSpan={2} className="num">RPN (S × O × E)</th>
              </>
            )}
            {canEdit && (
              <th scope="col" rowSpan={headerSpan} className="flow-action-cell">
                <span className="visually-hidden">ลบ</span>
              </th>
            )}
          </tr>

          {/* Row 3: Sub-Columns under Re-Calculate RPN */}
          {showPreventiveMitigation && (
            <tr className="fmea-sub-header-row fmea-recalc-sub-row">
              <th scope="col" className="num">Severity</th>
              <th scope="col" className="num">Occurrence</th>
              <th scope="col" className="num">Escaping Detection</th>
            </tr>
          )}
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const rpn = row.severity * row.occurrence * row.detection;
            const riskLevel = rpnRiskClass(rpn);

            const rs = row.recalcSeverity ?? null;
            const ro = row.recalcOccurrence ?? null;
            const rd = row.recalcDetection ?? null;
            const recalcRpn = rs !== null && ro !== null && rd !== null ? rs * ro * rd : null;
            const recalcRiskLevel = recalcRpn !== null ? rpnRiskClass(recalcRpn) : null;

            return (
              <tr key={row.id} data-testid={`fmea-grouped-row-${String(idx)}`}>
                <td className="num">
                  <strong>{idx + 1}</strong>
                </td>
                <td>
                  <textarea
                    rows={2}
                    className="fmea-cell-textarea"
                    aria-label={`Process Step แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-process-${String(idx)}`}
                    value={row.processStep}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { processStep: e.target.value });
                    }}
                  />
                </td>
                <td>
                  <textarea
                    rows={2}
                    className="fmea-cell-textarea"
                    aria-label={`Potential Failure Mode แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-mode-${String(idx)}`}
                    value={row.failureMode}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { failureMode: e.target.value });
                    }}
                  />
                </td>
                <td>
                  <textarea
                    rows={2}
                    className="fmea-cell-textarea"
                    aria-label={`Effect of Potential Failure แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-effect-${String(idx)}`}
                    value={row.effect}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { effect: e.target.value });
                    }}
                  />
                </td>
                <td className="num">
                  <select
                    className="fmea-scale-select"
                    aria-label={`Severity แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-sev-${String(idx)}`}
                    value={String(row.severity)}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { severity: Number(e.target.value) });
                    }}
                  >
                    {SCALE_VALUES.map((n) => (
                      <option key={n} value={String(n)}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <textarea
                    rows={3}
                    className="fmea-cell-textarea"
                    aria-label={`Root Cause(s) แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-cause-${String(idx)}`}
                    value={row.cause}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { cause: e.target.value });
                    }}
                  />
                </td>
                <td className="num">
                  <select
                    className="fmea-scale-select"
                    aria-label={`Occurrence แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-occ-${String(idx)}`}
                    value={String(row.occurrence)}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { occurrence: Number(e.target.value) });
                    }}
                  >
                    {SCALE_VALUES.map((n) => (
                      <option key={n} value={String(n)}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="num">
                  <select
                    className="fmea-scale-select"
                    aria-label={`Escaping Detection แถวที่ ${String(idx + 1)}`}
                    data-testid={`fmea-det-${String(idx)}`}
                    value={String(row.detection)}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patchRow(idx, { detection: Number(e.target.value) });
                    }}
                  >
                    {SCALE_VALUES.map((n) => (
                      <option key={n} value={String(n)}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="num" data-testid={`fmea-grouped-rpn-${String(idx)}`}>
                  <span className={`risk-badge risk-badge-${riskLevel}`}>{rpn}</span>
                </td>

                {showPreventiveMitigation && (
                  <>
                    <td>
                      <div className="fmea-ap-list">
                        {row.actionProposals.map((ap) => (
                          <span key={ap} className="fmea-ap-chip">
                            <Link
                              to={`/flows/${encodeURIComponent(flowId)}/action-proposals/${encodeURIComponent(ap)}`}
                              className="fmea-ap-link"
                              data-testid={`fmea-ap-link-${String(idx)}-${ap}`}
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
                            data-testid={`fmea-add-ap-${String(idx)}`}
                            onClick={() => {
                              addActionProposal(idx);
                            }}
                          >
                            + Add AP
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Re-Calculate RPN: Post-Mitigation Severity, Occurrence, Escaping Detection */}
                    <td className="num">
                      <select
                        className="fmea-scale-select"
                        aria-label={`Re-Calculate Severity แถวที่ ${String(idx + 1)}`}
                        data-testid={`fmea-recalc-sev-${String(idx)}`}
                        value={rs === null ? '' : String(rs)}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { recalcSeverity: parseNullableScale(e.target.value) });
                        }}
                      >
                        <option value="">—</option>
                        {SCALE_VALUES.map((n) => (
                          <option key={n} value={String(n)}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="num">
                      <select
                        className="fmea-scale-select"
                        aria-label={`Re-Calculate Occurrence แถวที่ ${String(idx + 1)}`}
                        data-testid={`fmea-recalc-occ-${String(idx)}`}
                        value={ro === null ? '' : String(ro)}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { recalcOccurrence: parseNullableScale(e.target.value) });
                        }}
                      >
                        <option value="">—</option>
                        {SCALE_VALUES.map((n) => (
                          <option key={n} value={String(n)}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="num">
                      <select
                        className="fmea-scale-select"
                        aria-label={`Re-Calculate Escaping Detection แถวที่ ${String(idx + 1)}`}
                        data-testid={`fmea-recalc-det-${String(idx)}`}
                        value={rd === null ? '' : String(rd)}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchRow(idx, { recalcDetection: parseNullableScale(e.target.value) });
                        }}
                      >
                        <option value="">—</option>
                        {SCALE_VALUES.map((n) => (
                          <option key={n} value={String(n)}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="num" data-testid={`fmea-recalc-rpn-${String(idx)}`}>
                      {recalcRpn !== null && recalcRiskLevel ? (
                        <span className={`risk-badge risk-badge-${recalcRiskLevel}`}>{recalcRpn}</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </>
                )}

                {canEdit && (
                  <td className="flow-action-cell">
                    <button
                      type="button"
                      className="priority-delete-btn"
                      data-testid={`fmea-delete-row-${String(idx)}`}
                      aria-label={`ลบแถว FMEA ที่ ${String(idx + 1)}`}
                      title="ลบแถวนี้"
                      onClick={() => {
                        removeRow(idx);
                      }}
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
