import type { FmeaResult } from '../api/types';

/**
 * ตาราง FMEA: แสดง S/O/D, RPN (จาก backend) และไฮไลต์ RPN สูง / Severity สูงแม้ RPN ต่ำ / ขาดเหตุผล.
 * @param props ผล FMEA
 * @returns JSX
 */
export function FmeaTable({ result }: { result: FmeaResult }) {
  // Step 1: ไม่มีรายการ
  if (result.rows.length === 0) {
    return <p className="muted">ยังไม่มีรายการ FMEA</p>;
  }
  // Step 2: เรียงตาม RPN มาก→น้อย (เพื่อแสดงผลเท่านั้น)
  const rows = [...result.rows].sort((a, b) => b.rpn - a.rpn);
  return (
    <div className="table-wrap">
      <table className="table">
        <caption>
          FMEA — RPN = S × O × D (เกณฑ์ RPN ≥ {result.rpnThreshold}, Severity สูง ≥ {result.highSeverityLevel})
        </caption>
        <thead>
          <tr>
            <th scope="col">Failure mode</th>
            <th scope="col">ผลกระทบ</th>
            <th scope="col">สาเหตุ</th>
            <th scope="col">S</th>
            <th scope="col">O</th>
            <th scope="col">D</th>
            <th scope="col">RPN</th>
            <th scope="col">หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const notes: string[] = [];
            if (r.highRpn) notes.push('RPN สูง');
            if (r.highSeverityLowRpn) notes.push('Severity สูงแม้ RPN ต่ำ — ต้องพิจารณา');
            else if (r.highSeverity) notes.push('Severity สูง');
            if (r.missingRationale) notes.push('ขาดเหตุผลประกอบคะแนน');
            return (
              <tr
                key={r.item.id}
                className={r.highSeverity ? 'row-danger' : r.highRpn ? 'row-warning' : undefined}
                data-testid={`fmea-row-${r.item.id}`}
              >
                <td>{r.item.failureMode}</td>
                <td>{r.item.effect}</td>
                <td>{r.item.cause}</td>
                <td title={r.item.severityRationale}>{r.item.severity}</td>
                <td title={r.item.occurrenceRationale}>{r.item.occurrence}</td>
                <td title={r.item.detectionRationale}>{r.item.detection}</td>
                <td>
                  <strong>{r.rpn}</strong>
                </td>
                <td>
                  {notes.length > 0 ? (
                    <ul className="inline-list">
                      {notes.map((n) => (
                        <li key={n}>
                          <span aria-hidden="true">⚠ </span>
                          {n}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    '-'
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
