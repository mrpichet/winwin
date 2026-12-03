package car.domain.flow;

import java.util.List;

/**
 * ผล Pareto 80/20.
 *
 * @param points     แท่งเรียงจาก Score มาก→น้อย
 * @param totalScore Score รวม
 * @param threshold  เส้นตัด (80)
 * @param message    ข้อความแจ้ง (เช่น Score รวมเป็น 0) หรือ null
 */
public record ParetoAnalysis(List<ParetoPoint> points, double totalScore, double threshold, String message) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public ParetoAnalysis {
        points = List.copyOf(points);
    }
}
