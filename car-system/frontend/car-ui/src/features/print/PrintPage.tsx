import { useParams } from 'react-router';
import { getCar } from '../../api/endpoints';
import { useSession } from '../../app/session';
import { ErrorState, Skeleton } from '../../components/States';
import { formatDate, formatDateTime } from '../../lib/date';
import { formatBaht, formatNumber, formatPercent } from '../../lib/format';
import { ACTION_LABEL, CAUSE_LABEL, KIND_LABEL, LEVEL_LABEL, PRIORITY_LABEL, SELECTION_LABEL, STATUS_LABEL, VERDICT_LABEL, label } from '../../lib/labels';
import { useAsync, useErrorText } from '../../lib/hooks';
import { safeHref } from '../../lib/url';

/**
 * หน้าพิมพ์ `/cars/{id}/print`: สรุป CAR ทั้งฉบับสำหรับพิมพ์หรือบันทึกเป็น PDF ผ่านเบราว์เซอร์ (ไม่มีเมนู).
 * @returns JSX
 */
export function PrintPage() {
  // Step 1: โหลดข้อมูล
  const { id = '' } = useParams();
  const { yearFormat, userName } = useSession();
  const { data, loading, error, reload } = useAsync(() => getCar(id), [id]);
  const errText = useErrorText(error);
  if (loading && !data) return <Skeleton rows={10} />;
  if (errText || !data) return <ErrorState message={errText ?? 'ไม่พบ CAR'} onRetry={reload} />;
  const car = data.car;
  const pc = car.problemCollection;
  // Step 2: render เป็นเอกสาร
  return (
    <article className="print-page">
      <div className="print-toolbar no-print">
        <button type="button" className="btn btn-primary" onClick={() => { window.print(); }}>
          พิมพ์ / บันทึก PDF
        </button>
      </div>
      <header>
        <h1>
          {car.carCode} {car.carName}
        </h1>
        <p>
          สถานะ: {STATUS_LABEL[car.status]} · {label(LEVEL_LABEL, car.carLevel)}
          {car.projectCode ? ` · โครงการ ${car.projectCode}` : ''} · ความสำคัญ {PRIORITY_LABEL[car.priority]} · รอบที่ {car.currentRound}
        </p>
        <p>
          เจ้าของ {userName(car.carOwnerId)} · ผู้รายงาน {userName(car.reporterId)} · ทีม {car.team ?? '-'} · กระบวนการ {car.process ?? '-'}
        </p>
        <p>
          สร้าง {formatDateTime(car.createdAt, yearFormat)}
          {car.closedAt ? ` · ปิด ${formatDateTime(car.closedAt, yearFormat)}` : ''} · พิมพ์เมื่อ {formatDateTime(new Date().toISOString(), yearFormat)}
        </p>
      </header>

      <section>
        <h2>1. คัดเลือกปัญหา (Select Problem)</h2>
        <p>
          ช่วงข้อมูล: {pc.periodLabel ?? '-'} ({formatDate(pc.periodStart, yearFormat)} – {formatDate(pc.periodEnd, yearFormat)}) · ชนิดข้อมูล{' '}
          {pc.dataType ?? '-'}
        </p>
        {pc.description && <p>{pc.description}</p>}
        <table className="table table-compact">
          <thead>
            <tr>
              <th scope="col">อันดับ</th>
              <th scope="col">หมวดปัญหา</th>
              <th scope="col">คะแนน</th>
              <th scope="col">Cum.</th>
              <th scope="col">Cum. %</th>
            </tr>
          </thead>
          <tbody>
            {data.pareto.rows.map((r) => (
              <tr key={r.id}>
                <td>{r.rank}</td>
                <td>{r.category}</td>
                <td>{r.score}</td>
                <td>{r.cumulative}</td>
                <td>{formatPercent(r.cumulativePercent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {car.rounds.map((r) => {
          const sel = r.selectionHistory.at(-1);
          return sel ? (
            <p key={r.number}>
              รอบ {r.number}: {SELECTION_LABEL[sel.status]} — {sel.decisionSummary ?? '-'}
              {sel.approvedBy ? ` (อนุมัติโดย ${userName(sel.approvedBy)} ${formatDate(sel.approvedDate, yearFormat)})` : ''}
            </p>
          ) : null;
        })}
      </section>

      <section>
        <h2>2. ตัวชี้วัด</h2>
        {car.metrics.length === 0 ? (
          <p>-</p>
        ) : (
          <ul>
            {car.metrics.map((m) => (
              <li key={m.id}>
                {m.name} ({m.unit ?? '-'}): baseline {formatNumber(m.baseline)}, เป้าหมาย {formatNumber(m.target)}, LSL {formatNumber(m.lsl)}, USL{' '}
                {formatNumber(m.usl)}
                {m.ppbRef ? `, PPB ${m.ppbRef}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      {car.rounds.map((r) => (
        <section key={r.number}>
          <h2>
            3.{r.number} การวิเคราะห์และมาตรการ — รอบที่ {r.number}
            {r.closed ? ' (ปิดรอบแล้ว)' : ''}
          </h2>
          {r.openReason && <p>เหตุผลที่เปิดรอบ: {r.openReason}</p>}
          <h3>ผลวิเคราะห์</h3>
          <ul>
            {r.analyses.map((a) => (
              <li key={a.id}>
                [{KIND_LABEL[a.kind]}] {a.title}
              </li>
            ))}
            {r.analyses.length === 0 && <li>-</li>}
          </ul>
          <h3>สาเหตุ</h3>
          <ul>
            {r.causes.map((c) => (
              <li key={c.id}>
                {c.description} — {CAUSE_LABEL[c.status]}, หลักฐาน {c.evidence.length} รายการ
                {c.confirmedBy ? ` (ยืนยันโดย ${userName(c.confirmedBy)})` : ''}
              </li>
            ))}
            {r.causes.length === 0 && <li>-</li>}
          </ul>
          <h3>มาตรการ</h3>
          <table className="table table-compact">
            <thead>
              <tr>
                <th scope="col">มาตรการ</th>
                <th scope="col">ผู้รับผิดชอบ</th>
                <th scope="col">กำหนดเสร็จ</th>
                <th scope="col">สถานะ</th>
                <th scope="col">ผลประสิทธิผล</th>
              </tr>
            </thead>
            <tbody>
              {r.actions.map((a) => {
                const ch = a.checks.at(-1);
                return (
                  <tr key={a.id}>
                    <td>{a.title}</td>
                    <td>{userName(a.ownerId)}</td>
                    <td>{formatDate(a.dueDate, yearFormat)}</td>
                    <td>{ACTION_LABEL[a.status]}</td>
                    <td>{ch ? `${formatNumber(ch.measuredValue)} (n=${String(ch.sampleSize)}) ${VERDICT_LABEL[ch.verdict]}` : '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}

      <section>
        <h2>4. ต้นทุนและบทเรียน</h2>
        <p>
          COPQ {formatBaht(data.cost.copq)} · ต้นทุนมาตรการ {formatBaht(data.cost.actionCost)} · ผลประโยชน์สุทธิ {formatBaht(data.cost.netBenefit)}
        </p>
        <p className="pre">{car.lessonsLearned ?? 'ยังไม่ได้บันทึกบทเรียน'}</p>
      </section>

      <section>
        <h2>5. หลักฐานและประวัติสถานะ</h2>
        <ul>
          {car.evidence.map((e) => (
            <li key={e.id}>
              {e.title} {safeHref(e.url) ? `(${e.url ?? ''})` : ''}
            </li>
          ))}
        </ul>
        <ol>
          {car.statusHistory.map((h, i) => (
            <li key={`${h.at}-${String(i)}`}>
              {formatDateTime(h.at, yearFormat)}: {h.from ? STATUS_LABEL[h.from] : 'เริ่ม'} → {STATUS_LABEL[h.to]} ({userName(h.actorId)})
              {h.reason ? ` — ${h.reason}` : ''}
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
