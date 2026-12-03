package car.domain.flow;

import car.domain.model.CarLevel;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * ข้อมูลตัวอย่างสำหรับทดสอบ CAR Flow.
 */
public final class FlowFixtures {

    private FlowFixtures() {
    }

    /**
     * CAR Flow ที่มีปัญหาและกลุ่มพร้อมคำนวณ.
     *
     * @param completedStep ขั้นที่ผ่านแล้ว
     * @return CAR Flow
     */
    public static CarFlow flow(int completedStep) {
        List<FlowProblem> ps = List.of(
                new FlowProblem("1", "Defect หลุด", "Testing", "PRJ-A", null, 40, 2),
                new FlowProblem("2", "Requirement ไม่ชัด", "Requirement", "PRJ-A", null, 30, 3),
                new FlowProblem("3", "Deploy ล้มเหลว", "Deployment", "PRJ-A", null, 20, 1),
                new FlowProblem("4", "เอกสารไม่ครบ", "Docs", "PRJ-A", null, 10, 1));
        List<ProblemGroup> gs = List.of(
                new ProblemGroup("g1", "Testing", List.of("1"), GroupOrigin.SYSTEM),
                new ProblemGroup("g2", "Requirement", List.of("2"), GroupOrigin.SYSTEM),
                new ProblemGroup("g3", "Deployment", List.of("3"), GroupOrigin.SYSTEM),
                new ProblemGroup("g4", "Docs", List.of("4"), GroupOrigin.SYSTEM));
        OffsetDateTime now = OffsetDateTime.parse("2026-12-03T10:00:00+07:00");
        return new CarFlow("flow-1", "FLOW-2026-0001", "ทดสอบ",
                new FlowScope(CarLevel.PROJECT, ScopeMode.PROJECTS, List.of("PRJ-A"), null, null), Technique.PARETO, 0.05,
                ps, null, gs, Map.of("g1", 2.0, "g2", 3.0, "g3", 1.0, "g4", 1.0), null, null, null, null, false, null,
                completedStep, 1, "u", now, now);
    }
}
