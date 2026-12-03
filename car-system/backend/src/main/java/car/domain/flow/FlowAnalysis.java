package car.domain.flow;

import java.util.List;

/**
 * ผลขั้นที่ 4: Score ทุกหมวด และผลของเทคนิคที่เลือก พร้อมหมวดที่ระบบแนะนำให้แก้.
 *
 * @param technique            เทคนิค
 * @param scores               Score เรียงมาก→น้อย
 * @param pareto               ผล Pareto (เมื่อ technique = PARETO) หรือ null
 * @param chiSquare            ผล chi-square (เมื่อ technique = HYPOTHESIS) หรือ null
 * @param recommendedGroupId   หมวดที่ระบบแนะนำ (null ถ้าไม่มีหมวด)
 * @param recommendationReason เหตุผลของคำแนะนำ
 */
public record FlowAnalysis(Technique technique, List<CategoryScore> scores, ParetoAnalysis pareto,
                           ChiSquareResult chiSquare, String recommendedGroupId, String recommendationReason) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public FlowAnalysis {
        scores = List.copyOf(scores);
    }
}
