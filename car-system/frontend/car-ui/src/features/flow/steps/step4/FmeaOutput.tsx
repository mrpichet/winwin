import { useMemo, useState } from 'react';
import { formatNumber } from '../../../../lib/format';
import { RECOMMENDED_RPN_THRESHOLD } from '../../flowConstants';
import { classifyRpnRisk } from '../../fmeaUtils';
import {
  loadFmeaScores,
  saveFmeaScores,
  scaleFrequencyToOccurrence,
  type FmeaScoreEntry,
  type FmeaScoresMap,
} from './step4Storage';
import type { TechniqueOutputProps } from './types';

const SCALE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

function buildInitialEntries(
  flowId: string,
  scores: TechniqueOutputProps['scores'],
): FmeaScoresMap {
  const saved = loadFmeaScores(flowId);
  const maxFreq = Math.max(1, ...scores.map((row) => row.frequency));
  const merged: FmeaScoresMap = { ...saved };

  for (const row of scores) {
    const existing = merged[row.id];
    const autoO = scaleFrequencyToOccurrence(row.frequency, maxFreq);
    if (!existing) {
      merged[row.id] = { severity: null, occurrence: autoO, detection: null, processActivity: '' };
    } else if (existing.occurrence === null) {
      merged[row.id] = { ...existing, occurrence: autoO, processActivity: existing.processActivity ?? '' };
    }
  }
  return merged;
}

/**
 * ส่วนแสดงผลเทคนิค FMEA (Failure Mode and Effects Analysis / RPN) แบบ Interactive ในขั้นที่ 4.
 * รองรับการกรอก S/O/D (1–10), คำนวณ RPN อัตโนมัติ, แสดง Risk Badge, การ์ดสรุป และเรียงตาม RPN สูงสุด.
 * @param props ข้อมูล flow และคะแนนแต่ละกลุ่ม
 * @returns JSX
 */
export function FmeaOutput({ flow, scores }: TechniqueOutputProps) {
  const [entries, setEntries] = useState<FmeaScoresMap>(() => buildInitialEntries(flow.id, scores));
  const [sortByRpn, setSortByRpn] = useState(false);

  const maxFreq = useMemo(() => Math.max(1, ...scores.map((row) => row.frequency)), [scores]);
  const groupProblemCount = useMemo(
    () => new Map(flow.groups.map((g) => [g.id, g.problemIds.length])),
    [flow.groups],
  );

  const updateField = (groupId: string, field: 'severity' | 'occurrence' | 'detection', raw: string) => {
    const value = raw === '' ? null : Number(raw);
    const valid = value !== null && Number.isInteger(value) && value >= 1 && value <= 10 ? value : null;
    setEntries((prev) => {
      const current = prev[groupId] ?? {
        severity: null,
        occurrence: scaleFrequencyToOccurrence(
          scores.find((r) => r.id === groupId)?.frequency ?? 0,
          maxFreq,
        ),
        detection: null,
        processActivity: '',
      };
      const next: FmeaScoresMap = {
        ...prev,
        [groupId]: { ...current, [field]: valid },
      };
      saveFmeaScores(flow.id, next);
      return next;
    });
  };

  const updateProcessActivity = (groupId: string, value: string) => {
    setEntries((prev) => {
      const current: FmeaScoreEntry = prev[groupId] ?? {
        severity: null,
        occurrence: scaleFrequencyToOccurrence(
          scores.find((r) => r.id === groupId)?.frequency ?? 0,
          maxFreq,
        ),
        detection: null,
        processActivity: '',
      };
      const next: FmeaScoresMap = {
        ...prev,
        [groupId]: { ...current, processActivity: value },
      };
      saveFmeaScores(flow.id, next);
      return next;
    });
  };

  const rows = useMemo(() => {
    const computed = scores.map((row) => {
      const entry = entries[row.id] ?? {
        severity: null,
        occurrence: scaleFrequencyToOccurrence(row.frequency, maxFreq),
        detection: null,
      };
      const rpn =
        entry.severity !== null && entry.occurrence !== null && entry.detection !== null
          ? entry.severity * entry.occurrence * entry.detection
          : null;
      return {
        ...row,
        problemCount: groupProblemCount.get(row.id) ?? 0,
        entry,
        rpn,
      };
    });

    if (!sortByRpn) return computed;
    return [...computed].sort((a, b) => (b.rpn ?? -1) - (a.rpn ?? -1));
  }, [scores, entries, maxFreq, groupProblemCount, sortByRpn]);

  const evaluatedRows = rows.filter((r) => r.rpn !== null);
  const topRisk = evaluatedRows.reduce<(typeof rows)[number] | null>(
    (best, row) => (!best || (row.rpn ?? 0) > (best.rpn ?? 0) ? row : best),
    null,
  );

  return (
    <section className="card technique-output-card" aria-labelledby="output-fmea-h" data-testid="technique-output-FMEA">
      <header className="technique-output-head">
        <div>
          <h3 id="output-fmea-h">FMEA</h3>
          <p className="muted">
            Failure Mode and Effects Analysis / RPN (S × O × E) — ค่า Occurrence (O) ถูกคำนวณตั้งต้นจากความถี่รวมและแก้ไขได้
          </p>
        </div>
        <div className="button-row">
          <button
            type="button"
            className={`btn ${sortByRpn ? 'btn-primary' : 'btn-secondary'}`}
            aria-pressed={sortByRpn}
            data-testid="fmea-sort-rpn"
            onClick={() => {
              setSortByRpn((prev) => !prev);
            }}
          >
            {sortByRpn ? 'เรียงตาม RPN สูงสุด ✓' : 'เรียงตาม RPN สูงสุด'}
          </button>
          <span className="technique-badge">FMEA</span>
        </div>
      </header>

      <div className="technique-kpi-grid" data-testid="fmea-summary-cards">
        <div className="technique-kpi-card" data-testid="fmea-top-risk">
          <span className="technique-kpi-label">Top Risk Category</span>
          <strong className="technique-kpi-value">
            {topRisk ? `${topRisk.name} (RPN ${String(topRisk.rpn)})` : 'ยังไม่มีผลประเมิน'}
          </strong>
        </div>
        <div className="technique-kpi-card" data-testid="fmea-progress">
          <span className="technique-kpi-label">Evaluation Progress</span>
          <strong className="technique-kpi-value">
            {evaluatedRows.length} / {rows.length} หมวดที่ประเมินแล้ว
          </strong>
        </div>
        <div className="technique-kpi-card" data-testid="fmea-threshold">
          <span className="technique-kpi-label">RPN Risk Thresholds</span>
          <strong className="technique-kpi-value">
            1–300 ต่ำ · 301–700 ปานกลาง · {RECOMMENDED_RPN_THRESHOLD}–1000 สูง
          </strong>
        </div>
      </div>

      <div className="table-wrap">
        <table className="table table-compact" data-testid="fmea-output-table">
          <caption className="visually-hidden">ตาราง FMEA สำหรับประเมิน Severity, Occurrence, Escaping Detection และคำนวณ RPN</caption>
          <thead>
            <tr>
              <th scope="col">หมวดปัญหา</th>
              <th scope="col">Process Activity</th>
              <th scope="col" className="num">จำนวนปัญหา</th>
              <th scope="col" className="num">ความถี่รวม</th>
              <th scope="col" className="num">Score ขั้น 2–3</th>
              <th
                scope="col"
                className="num"
                title="Severity (1–10): 1 = ผลกระทบน้อยมาก, 5 = ผลกระทบปานกลาง, 10 = ร้ายแรงมาก/กระทบความปลอดภัยหรือระบบหลัก"
              >
                <span className="th-tooltip">Severity (S) ⓘ</span>
              </th>
              <th
                scope="col"
                className="num"
                title="Occurrence (1–10): 1 = เกิดยากมาก, 5 = เกิดเป็นครั้งคราว, 10 = เกิดบ่อยมาก (ตั้งต้นจากความถี่รวม)"
              >
                <span className="th-tooltip">Occurrence (O) ⓘ</span>
              </th>
              <th
                scope="col"
                className="num"
                title="Escaping Detection (1–10): 1 = ตรวจพบได้แน่นอนก่อนหลุดรอด, 5 = ตรวจพบได้ปานกลาง, 10 = แทบตรวจไม่พบ"
              >
                <span className="th-tooltip">Escaping Detection (E) ⓘ</span>
              </th>
              <th scope="col" className="num">RPN (S × O × E)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const risk = row.rpn !== null ? classifyRpnRisk(row.rpn) : null;
              return (
                <tr key={row.id} data-testid={`fmea-row-${row.id}`}>
                  <td>{row.name}</td>
                  <td>
                    <input
                      type="text"
                      className="cell-input"
                      aria-label={`Process Activity ของหมวด ${row.name}`}
                      data-testid={`fmea-activity-${row.id}`}
                      placeholder="ระบุ Process Activity"
                      maxLength={500}
                      disabled={!flow.canEdit}
                      value={row.entry.processActivity ?? ''}
                      onChange={(e) => {
                        updateProcessActivity(row.id, e.target.value);
                      }}
                    />
                  </td>
                  <td className="num">{row.problemCount}</td>
                  <td className="num">{row.frequency}</td>
                  <td className="num muted">{formatNumber(row.score)}</td>
                  <td className="num">
                    <select
                      className="fmea-scale-select"
                      aria-label={`Severity ของหมวด ${row.name}`}
                      data-testid={`fmea-s-${row.id}`}
                      disabled={!flow.canEdit}
                      value={row.entry.severity === null ? '' : String(row.entry.severity)}
                      onChange={(e) => {
                        updateField(row.id, 'severity', e.target.value);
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
                      aria-label={`Occurrence ของหมวด ${row.name}`}
                      data-testid={`fmea-o-${row.id}`}
                      disabled={!flow.canEdit}
                      value={row.entry.occurrence === null ? '' : String(row.entry.occurrence)}
                      onChange={(e) => {
                        updateField(row.id, 'occurrence', e.target.value);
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
                      aria-label={`Escaping Detection ของหมวด ${row.name}`}
                      data-testid={`fmea-d-${row.id}`}
                      disabled={!flow.canEdit}
                      value={row.entry.detection === null ? '' : String(row.entry.detection)}
                      onChange={(e) => {
                        updateField(row.id, 'detection', e.target.value);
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
                  <td className="num" data-testid={`fmea-rpn-${row.id}`}>
                    {row.rpn !== null && risk ? (
                      <span className="rpn-cell">
                        <strong>{row.rpn}</strong>
                        <span className={`risk-badge risk-badge-${risk.level}`} data-testid={`fmea-risk-${row.id}`}>
                          {risk.label}
                        </span>
                      </span>
                    ) : (
                      <span className="muted">รอระบุ S/O/E</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
