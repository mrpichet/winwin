import { ScoreParetoChart } from '../../../../components/charts/ScoreParetoChart';
import type { TechniqueOutputProps } from './types';

/**
 * ส่วนแสดงผลเทคนิค Pareto Chart ในขั้นที่ 4.
 * @param props ข้อมูล flow คะแนน และผลคำนวณจาก backend
 * @returns JSX
 */
export function ParetoOutput({ analysis }: TechniqueOutputProps) {
  return (
    <section className="card technique-output-card" aria-labelledby="output-pareto-h" data-testid="technique-output-PARETO">
      <header className="technique-output-head">
        <div>
          <h3 id="output-pareto-h">Pareto</h3>
          <p className="muted">Pareto Chart (80/20 Vital Few) จาก Score = ความถี่ × น้ำหนัก</p>
        </div>
        <span className="technique-badge">Pareto</span>
      </header>
      {analysis?.pareto ? (
        <div className="stack" data-testid="pareto-result">
          <ScoreParetoChart pareto={analysis.pareto} />
          {analysis.recommendationReason && (
            <p className="banner" data-testid="recommendation">
              <strong>ผลแนะนำ: </strong>
              {analysis.recommendationReason}
            </p>
          )}
        </div>
      ) : (
        <p className="hint" data-testid="pareto-pending">
          กดปุ่ม “คำนวณ” ด้านล่างเพื่อสร้างกราฟ Pareto และดูกลุ่ม Vital Few (80%)
        </p>
      )}
    </section>
  );
}
