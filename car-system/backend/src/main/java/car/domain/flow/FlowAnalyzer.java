package car.domain.flow;

import car.domain.calc.ParetoCalculator;
import car.domain.calc.ParetoResult;
import car.domain.calc.ParetoRow;
import car.domain.model.analysis.ParetoInput;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * คำนวณขั้นที่ 4 (Java ล้วน): Score = frequency × weight, Pareto 80/20 และ chi-square
 * แล้วหาหมวดที่แนะนำสำหรับขั้นที่ 5.
 */
public final class FlowAnalyzer {

    /** เส้น 80/20 */
    public static final double PARETO_THRESHOLD = 80.0;
    /** น้ำหนักเริ่มต้นของหมวดเมื่อผู้ใช้ยังไม่กำหนด */
    public static final double DEFAULT_WEIGHT = 1.0;

    private FlowAnalyzer() {
    }

    /**
     * คำนวณ Score ของทุกหมวด.
     *
     * @param problems ปัญหาทั้งหมด
     * @param groups   กลุ่ม (หมวด)
     * @param weights  น้ำหนักต่อกลุ่ม (ไม่มี = 1)
     * @return Score เรียงมาก→น้อย แล้วตามความถี่มาก→น้อย แล้วตามชื่อ
     */
    public static List<CategoryScore> scores(List<FlowProblem> problems, List<ProblemGroup> groups,
                                             Map<String, Double> weights) {
        // Step 1: ความถี่ของหมวด = ผลรวมความถี่ของสมาชิก
        Map<String, Integer> freqById = new HashMap<>();
        problems.forEach(p -> freqById.put(p.id(), p.frequency()));
        List<CategoryScore> out = new ArrayList<>();
        for (ProblemGroup g : groups) {
            int f = g.problemIds().stream().mapToInt(id -> freqById.getOrDefault(id, 0)).sum();
            double w = weights == null ? DEFAULT_WEIGHT : weights.getOrDefault(g.id(), DEFAULT_WEIGHT);
            out.add(new CategoryScore(g.id(), g.name(), f, w, f * w));
        }
        // Step 2: เรียงแบบ deterministic
        out.sort(Comparator.comparingDouble(CategoryScore::score).reversed()
                .thenComparing(Comparator.comparingInt(CategoryScore::frequency).reversed())
                .thenComparing(CategoryScore::name));
        return out;
    }

    /**
     * Pareto 80/20 บน Score (ใช้ ParetoCalculator เดิมคำนวณร้อยละสะสม).
     *
     * @param scores Score เรียงแล้ว
     * @return ผล Pareto พร้อม vital few
     */
    public static ParetoAnalysis pareto(List<CategoryScore> scores) {
        // Step 1: แปลงเป็น input ของ ParetoCalculator (คงลำดับเดิมด้วย no)
        List<ParetoInput> inputs = new ArrayList<>();
        for (int i = 0; i < scores.size(); i++) {
            CategoryScore s = scores.get(i);
            inputs.add(new ParetoInput(s.groupId(), i + 1, s.name(), s.frequency(), s.weight()));
        }
        ParetoResult r = ParetoCalculator.compute(inputs);
        double total = r.total().doubleValue();
        // Step 2: vital few = แท่งที่ร้อยละสะสมก่อนหน้ายังไม่ถึง 80% (รวมแท่งที่ข้ามเส้น)
        List<ParetoPoint> points = new ArrayList<>();
        double previousCum = 0;
        for (ParetoRow row : r.rows()) {
            double cum = row.cumulativePercent() == null ? 0 : row.cumulativePercent().doubleValue();
            double score = row.score().doubleValue();
            double pct = total == 0 ? 0 : Math.round(score * 10000.0 / total) / 100.0;
            boolean vital = total > 0 && score > 0 && previousCum < PARETO_THRESHOLD;
            points.add(new ParetoPoint(row.id(), row.category(), row.frequency(), row.weight(), score, pct, cum, vital));
            previousCum = cum;
        }
        return new ParetoAnalysis(points, total, PARETO_THRESHOLD, r.message());
    }

    /**
     * วิเคราะห์ขั้นที่ 4 ทั้งหมดตามเทคนิคของ flow.
     *
     * @param flow CAR Flow (ต้องมีกลุ่มแล้ว)
     * @return ผลวิเคราะห์
     */
    public static FlowAnalysis analyze(CarFlow flow) {
        // Step 1: Score
        List<CategoryScore> scores = scores(flow.problems(), flow.groups(), flow.weights());
        Technique t = flow.technique() == null ? Technique.PARETO : flow.technique();
        // Step 2: ตามเทคนิค (switch expression)
        return switch (t) {
            case PARETO -> {
                ParetoAnalysis p = pareto(scores);
                String rec = p.points().stream().filter(ParetoPoint::vitalFew).findFirst().map(ParetoPoint::groupId).orElse(null);
                yield new FlowAnalysis(t, scores, p, null, rec, rec == null ? "ยังไม่มีหมวดที่มี Score มากกว่า 0"
                        : "หมวดที่มี Score สูงสุดในกลุ่ม vital few (80/20)");
            }
            case HYPOTHESIS -> {
                ChiSquareResult c = ChiSquareTest.test(scores, flow.alpha());
                yield recommendHypothesis(t, scores, c);
            }
        };
    }

    private static FlowAnalysis recommendHypothesis(Technique t, List<CategoryScore> scores, ChiSquareResult c) {
        // Step 1: ถ้าปฏิเสธ H0 → หมวดที่ Score สูงสุดในบรรดาหมวดที่ residual เป็นบวกอย่างมีนัยสำคัญ
        if (c.rejectH0()) {
            for (CategoryScore s : scores) {
                boolean sig = c.rows().stream().anyMatch(r -> r.groupId().equals(s.groupId()) && r.significant() && r.residual() > 0);
                if (sig) {
                    return new FlowAnalysis(t, scores, null, c, s.groupId(),
                            "หมวดที่เกิดบ่อยกว่าที่คาดอย่างมีนัยสำคัญ (residual > " + c.criticalResidual() + ") และมี Score สูงสุด");
                }
            }
        }
        // Step 2: ไม่เช่นนั้นแนะนำหมวดที่ Score สูงสุด พร้อมบอกว่าไม่มีนัยสำคัญ
        String rec = scores.isEmpty() || scores.getFirst().score() <= 0 ? null : scores.getFirst().groupId();
        return new FlowAnalysis(t, scores, null, c, rec, rec == null ? "ยังไม่มีหมวดที่มี Score มากกว่า 0"
                : "ไม่มีหมวดที่เด่นอย่างมีนัยสำคัญ จึงแนะนำหมวดที่ Score สูงสุด");
    }
}
