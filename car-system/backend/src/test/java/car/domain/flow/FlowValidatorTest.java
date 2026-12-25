package car.domain.flow;

import car.domain.error.FieldError;
import car.domain.model.CarLevel;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบการตรวจข้อมูลของแต่ละขั้น (ข้อมูลไม่ครบ → ไปขั้นถัดไปไม่ได้).
 */
class FlowValidatorTest {

    private static final List<String> PROJECTS = List.of("PRJ-A", "PRJ-B", "PRJ-C");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);

    private static boolean has(List<FieldError> e, String field) {
        return e.stream().anyMatch(x -> x.field().startsWith(field));
    }

    @Test
    @DisplayName("ขั้นที่ 1: Project = 1 โครงการ, Organization = ≥ 2 โครงการ หรือช่วงวันที่ที่ถูกต้อง")
    void scope() {
        assertTrue(new FlowScope(CarLevel.PROJECT, ScopeMode.PROJECTS, List.of("PRJ-A"), null, null).validate(PROJECTS).isEmpty());
        assertTrue(has(new FlowScope(CarLevel.PROJECT, ScopeMode.PROJECTS, List.of("PRJ-A", "PRJ-B"), null, null).validate(PROJECTS), "projectCodes"));
        assertTrue(has(new FlowScope(CarLevel.ORGANIZATION, ScopeMode.PROJECTS, List.of("PRJ-A"), null, null).validate(PROJECTS), "projectCodes"));
        assertTrue(new FlowScope(CarLevel.ORGANIZATION, ScopeMode.PROJECTS, List.of("PRJ-A", "PRJ-B"), null, null).validate(PROJECTS).isEmpty());
        assertTrue(has(new FlowScope(CarLevel.ORGANIZATION, ScopeMode.DATE_RANGE, List.of(), TODAY, TODAY.minusDays(1)).validate(PROJECTS), "to"));
        assertTrue(has(new FlowScope(CarLevel.ORGANIZATION, ScopeMode.DATE_RANGE, List.of(), null, TODAY).validate(PROJECTS), "from"));
        assertTrue(has(new FlowScope(CarLevel.ORGANIZATION, ScopeMode.PROJECTS, List.of("PRJ-A", "X"), null, null).validate(PROJECTS), "projectCodes"));
        assertTrue(has(FlowValidator.scope(" ", null), "title"));
        assertTrue(has(FlowValidator.scope("x", null), "technique"));
    }

    @Test
    @DisplayName("ขั้นที่ 2: ชื่อ โครงการในขอบเขต ความถี่ น้ำหนัก 1–10; หมวดเว้นว่างได้")
    void problems() {
        FlowScope scope = new FlowScope(CarLevel.PROJECT, ScopeMode.PROJECTS, List.of("PRJ-A"), null, null);
        assertTrue(has(FlowValidator.problems(List.of(), null, scope, PROJECTS), "problems"));
        List<FieldError> e = FlowValidator.problems(List.of(
                new FlowProblem("1", "", "", "PRJ-B", null, -1, 11)), null, scope, PROJECTS);
        assertFalse(has(e, "problems[0].name"));
        assertFalse(has(e, "problems[0].category"));
        assertTrue(has(e, "problems[0].projectCode"));
        assertTrue(has(e, "problems[0].frequency"));
        assertTrue(has(e, "problems[0].weight"));
        assertTrue(has(FlowValidator.problems(List.of(
                new FlowProblem("1", "x".repeat(FlowValidator.MAX_TEXT + 1), "c", "PRJ-A", null, 1, 1)),
                null, scope, PROJECTS), "problems[0].name"));
        assertTrue(has(FlowValidator.problems(List.of(new FlowProblem("1", "n", "c", "PRJ-A", null, 1, 1)),
                List.of("id", "name"), scope, PROJECTS), "columnOrder"));
        assertTrue(FlowValidator.problems(List.of(new FlowProblem("1", "n", "c", "PRJ-A", null, 1, 1)),
                List.of("weight", "id", "name", "category", "projectCode", "description", "frequency"), scope, PROJECTS).isEmpty());
        assertTrue(FlowValidator.problems(List.of(new FlowProblem("1", "n", "c", "PRJ-A", "PRJ-A", null, 1,
                new BigDecimal("1.123456789012345678"))), null, scope, PROJECTS).isEmpty());
        assertTrue(has(FlowValidator.problems(List.of(new FlowProblem("1", "n", "c", "PRJ-A", "PRJ-A", null, 1,
                new BigDecimal("1.1234567890123456789"))), null, scope, PROJECTS), "problems[0].weight"));
        List<FlowProblem> differentWeights = List.of(
                new FlowProblem("1", "same", "c", "PRJ-A", "PRJ-A", "d", 2, new BigDecimal("2")),
                new FlowProblem("2", "same", "c", "PRJ-A", "PRJ-A", "d", 2, new BigDecimal("3")));
        assertTrue(FlowValidator.problems(differentWeights, null, scope, PROJECTS).isEmpty());
        List<FlowProblem> sameWeight = List.of(
                new FlowProblem("1", "same", "c", "PRJ-A", "PRJ-A", "d", 2, new BigDecimal("2.0")),
                new FlowProblem("2", "same", "c", "PRJ-A", "PRJ-A", "d", 2, new BigDecimal("2.00")));
        assertTrue(has(FlowValidator.problems(sameWeight, null, scope, PROJECTS), "problems[1].name"));
    }

    @Test
    @DisplayName("ขั้นที่ 3: อนุญาตให้มีปัญหาที่ยังไม่ได้จัดกลุ่มได้ แต่ห้ามชื่อหมวดว่าง/ซ้ำหรือปัญหาซ้ำหลายกลุ่ม")
    void groups() {
        List<FlowProblem> ps = List.of(new FlowProblem("1", "a", "c", "PRJ-A", null, 1, 1), new FlowProblem("2", "b", "c", "PRJ-A", null, 1, 1));
        assertTrue(FlowValidator.groups(List.of(new ProblemGroup("g1", "A", List.of("1"), GroupOrigin.USER)), ps).isEmpty());
        assertTrue(has(FlowValidator.groups(List.of(new ProblemGroup("g1", "A", List.of("1", "2"), GroupOrigin.USER),
                new ProblemGroup("g2", "a", List.of("2"), GroupOrigin.USER)), ps), "groups[1]"));
        assertTrue(has(FlowValidator.groups(List.of(new ProblemGroup("g1", " ", List.of("1", "2"), GroupOrigin.USER)), ps), "groups[0].name"));
        assertTrue(FlowValidator.groups(List.of(new ProblemGroup("g1", "A", List.of("1", "2"), GroupOrigin.USER)), ps).isEmpty());
    }

    @Test
    @DisplayName("ขั้นที่ 4–5: น้ำหนักทุกหมวด และเหตุผลเมื่อเลือกต่างจากผล")
    void calculationAndSelection() {
        List<ProblemGroup> gs = List.of(new ProblemGroup("g1", "A", List.of("1"), GroupOrigin.USER),
                new ProblemGroup("g2", "B", List.of("2"), GroupOrigin.USER));
        assertTrue(has(FlowValidator.calculation(Map.of("g1", 2.0), gs, Technique.PARETO, 0.05), "weights.g2"));
        assertTrue(has(FlowValidator.calculation(Map.of("g1", 2.0, "g2", 3.0), gs, Technique.HYPOTHESIS, 0.2), "alpha"));
        assertTrue(FlowValidator.calculation(Map.of("g1", 2.0, "g2", 3.0), gs, Technique.HYPOTHESIS, 0.01).isEmpty());
        assertTrue(FlowValidator.selection("g1", null, "g1", gs).isEmpty());
        assertTrue(has(FlowValidator.selection("g2", " ", "g1", gs), "reason"));
        assertTrue(FlowValidator.selection("g2", "ลูกค้าร้องเรียนมากกว่า", "g1", gs).isEmpty());
        assertTrue(has(FlowValidator.selection(List.of(), null, "g1", gs), "groupIds"));
    }

    @Test
    @DisplayName("ขั้นที่ 7–9: สาเหตุต้องมีทั้งสองประเภท, มาตรการครบ, ผลประสิทธิผลครบ")
    void causesActionsEffectiveness() {
        List<ConfirmedCause> onlyOcc = List.of(new ConfirmedCause("c1", "x", CauseKind.OCCURRENCE, null));
        assertTrue(has(FlowValidator.causes(onlyOcc), "escape"));
        List<ConfirmedCause> both = List.of(onlyOcc.getFirst(), new ConfirmedCause("c2", "y", CauseKind.ESCAPE, null));
        assertTrue(FlowValidator.causes(both).isEmpty());
        List<FieldError> a = FlowValidator.actions(List.of(new FlowAction("a1", "t", "", "nobody", TODAY.minusDays(1), List.of())),
                both, Set.of("u1"), TODAY);
        assertTrue(has(a, "actions[0].details"));
        assertTrue(has(a, "actions[0].ownerId"));
        assertTrue(has(a, "actions[0].dueDate"));
        assertTrue(has(a, "actions[0].causeIds"));
        assertTrue(FlowValidator.actions(List.of(new FlowAction("a1", "t", "d", "u1", TODAY, List.of("c1"))), both, Set.of("u1"), TODAY).isEmpty());
        assertTrue(has(FlowValidator.effectiveness(null, TODAY), "measures"));
        EffectivenessResult ok = new EffectivenessResult(List.of(new EffectivenessMeasure("m1", "defect", 10, 4, true)), TODAY, "ดีขึ้น");
        assertTrue(FlowValidator.effectiveness(ok, TODAY).isEmpty());
        assertTrue(ok.effective());
        assertEquals(60.0, ok.measures().getFirst().changePercent());
        assertTrue(has(FlowValidator.effectiveness(new EffectivenessResult(ok.measures(), TODAY.plusDays(1), ""), TODAY), "checkedOn"));
    }

    @Test
    @DisplayName("ต้องผ่านขั้นก่อนหน้าก่อนบันทึกขั้นถัดไป")
    void reachable() {
        CarFlow f = FlowFixtures.flow(2);
        assertTrue(FlowValidator.reachable(f, FlowStep.GROUPING).isEmpty());
        assertEquals("step", FlowValidator.reachable(f, FlowStep.CALCULATION).getFirst().field());
    }
}
