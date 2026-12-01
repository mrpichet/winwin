import type {
  AnalysisView,
  Descriptive,
  FmeaResult,
  ParetoResult,
  StatisticsOutcome,
} from '../../api/types';
import { ParetoChart } from '../../components/charts/ParetoChart';
import { FmeaTable } from '../../components/FmeaTable';
import { SafeLink } from '../../components/SafeLink';
import { formatNumber } from '../../lib/format';

/** ผลสรุป ODC จาก backend. */
interface OdcSummary {
  total: number;
  byType: Record<string, number>;
  byTrigger: Record<string, number>;
  byActivity: Record<string, number>;
  byImpact: Record<string, number>;
  topType: string | null;
}

/** ผลสรุป Bottleneck จาก backend. */
interface BottleneckSummary {
  slowestStep: string | null;
  slowestMinutes: number;
  longestQueueStep: string | null;
  longestQueue: number;
  totalLeadMinutes: number;
  waitRatioPercent: number;
}

/**
 * ตารางสถิติเชิงพรรณนา.
 * @param props ชื่อชุดข้อมูลและค่า
 * @returns JSX
 */
function DescRow({ name, d }: { name: string; d: Descriptive }) {
  // Step 1: หนึ่งแถว
  return (
    <tr>
      <th scope="row">{name}</th>
      <td>{d.n}</td>
      <td>{formatNumber(d.mean, 3)}</td>
      <td>{formatNumber(d.sd, 3)}</td>
      <td>
        {formatNumber(d.ciLow, 3)} – {formatNumber(d.ciHigh, 3)}
      </td>
      <td>
        {formatNumber(d.min, 3)} / {formatNumber(d.max, 3)}
      </td>
    </tr>
  );
}

/**
 * ตารางนับจำนวนตามหมวด.
 * @param props หัวข้อและค่า
 * @returns JSX
 */
function CountList({ title, counts }: { title: string; counts: Record<string, number> }) {
  // Step 1: เรียงมากไปน้อย
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return (
    <div>
      <h4>{title}</h4>
      <ul className="inline-list">
        {entries.map(([k, v]) => (
          <li key={k}>
            {k}: {v}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * แสดงผลการวิเคราะห์หนึ่งชิ้นตามชนิด (ผลคำนวณมาจาก backend ทั้งหมด).
 * @param props ผลวิเคราะห์
 * @returns JSX
 */
export function AnalysisResult({ view }: { view: AnalysisView }) {
  // Step 1: แยกตามชนิดข้อมูลที่บันทึก
  const data = view.artifact.data;
  switch (data.type) {
    case 'PARETO':
      return <ParetoChart result={view.result as ParetoResult} title={view.artifact.title} />;
    case 'FMEA':
      return <FmeaTable result={view.result as FmeaResult} />;
    case 'FISHBONE':
      return (
        <div>
          <p>
            <strong>ปัญหา:</strong> {data.problem}
          </p>
          <ul>
            {data.categories.map((c) => (
              <li key={c.name}>
                <strong>{c.name}</strong>: {c.causes.join(', ') || '-'}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'FIVE_WHYS':
      return (
        <div>
          <p>
            <strong>ปัญหา:</strong> {data.problem}
          </p>
          <ol>
            {data.whys.map((w, i) => (
              <li key={`${String(i)}-${w}`}>ทำไม: {w}</li>
            ))}
          </ol>
          <p>
            <strong>สาเหตุราก (สมมติฐาน):</strong> {data.rootCause}
          </p>
        </div>
      );
    case 'ODC': {
      const r = view.result as OdcSummary;
      return (
        <div>
          <p>
            จำนวน defect {r.total} รายการ · Defect type ที่พบมากที่สุด: {r.topType ?? '-'}
          </p>
          <div className="grid-2">
            <CountList title="Defect type" counts={r.byType} />
            <CountList title="Trigger" counts={r.byTrigger} />
            <CountList title="Activity" counts={r.byActivity} />
            <CountList title="Impact" counts={r.byImpact} />
          </div>
        </div>
      );
    }
    case 'BOTTLENECK': {
      const r = view.result as BottleneckSummary;
      return (
        <dl className="dl">
          <dt>ขั้นตอนที่ใช้เวลานานที่สุด</dt>
          <dd>
            {r.slowestStep ?? '-'} ({formatNumber(r.slowestMinutes)} นาที)
          </dd>
          <dt>คิวยาวที่สุด</dt>
          <dd>
            {r.longestQueueStep ?? '-'} ({r.longestQueue})
          </dd>
          <dt>Lead time รวม</dt>
          <dd>{formatNumber(r.totalLeadMinutes)} นาที</dd>
          <dt>สัดส่วนเวลารอ</dt>
          <dd>{formatNumber(r.waitRatioPercent)}%</dd>
        </dl>
      );
    }
    case 'STATISTICS': {
      const r = view.result as StatisticsOutcome;
      return (
        <div>
          <p className="muted">
            นิยาม: {data.metricDefinition || '-'} · แหล่งข้อมูล: {data.dataSource || '-'} · ระดับความเชื่อมั่น{' '}
            {formatNumber(data.confidenceLevel * 100, 0)}%
          </p>
          <div className="table-wrap">
            <table className="table table-compact">
              <thead>
                <tr>
                  <th scope="col">ชุดข้อมูล</th>
                  <th scope="col">n</th>
                  <th scope="col">ค่าเฉลี่ย</th>
                  <th scope="col">SD</th>
                  <th scope="col">ช่วงความเชื่อมั่นของค่าเฉลี่ย</th>
                  <th scope="col">ต่ำสุด / สูงสุด</th>
                </tr>
              </thead>
              <tbody>
                {r.before && <DescRow name={data.beforeLabel} d={r.before} />}
                {r.after && <DescRow name={data.afterLabel} d={r.after} />}
              </tbody>
            </table>
          </div>
          {r.tTest && (
            <p>
              {r.tTest.paired ? 'Paired t-test' : 'Welch two-sample t-test'}: ผลต่างค่าเฉลี่ย {formatNumber(r.tTest.meanDifference, 3)} (CI{' '}
              {formatNumber(r.tTest.ciLow, 3)} – {formatNumber(r.tTest.ciHigh, 3)}), t = {formatNumber(r.tTest.tStatistic, 3)}, df ={' '}
              {formatNumber(r.tTest.degreesOfFreedom, 1)}, p = {formatNumber(r.tTest.pValue, 4)}
            </p>
          )}
          {r.correlation && (
            <p>
              Pearson r = {formatNumber(r.correlation.r, 3)} (R² = {formatNumber(r.correlation.rSquare, 3)}), p ={' '}
              {formatNumber(r.correlation.pValue, 4)}, n = {r.correlation.n}
            </p>
          )}
        </div>
      );
    }
    case 'EXTERNAL':
      return (
        <dl className="dl">
          <dt>วิธี / เครื่องมือ</dt>
          <dd>
            {data.methodName} / {data.tool}
          </dd>
          <dt>ขนาดตัวอย่าง / ช่วงเวลา</dt>
          <dd>
            {data.sampleSize ?? '-'} / {data.period}
          </dd>
          <dt>สมมติฐาน</dt>
          <dd>{data.hypothesis}</dd>
          <dt>สรุปผล</dt>
          <dd>{data.resultSummary}</dd>
          <dt>p-value / CI</dt>
          <dd>
            {formatNumber(data.pValue, 4)} / {formatNumber(data.ciLow, 3)} – {formatNumber(data.ciHigh, 3)}
          </dd>
          <dt>หลักฐาน</dt>
          <dd>
            <SafeLink href={data.evidenceUrl}>{data.evidenceUrl || '-'}</SafeLink>
          </dd>
        </dl>
      );
  }
}
