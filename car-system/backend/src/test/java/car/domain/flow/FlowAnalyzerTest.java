package car.domain.flow;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบ Score, Pareto 80/20 และการเปลี่ยนเทคนิค.
 */
class FlowAnalyzerTest {

    @Test
    @DisplayName("Score = frequency × weight เรียงมาก→น้อย และ Pareto ระบุ vital few ถึง 80%")
    void paretoVitalFew() {
        FlowAnalysis a = FlowAnalyzer.analyze(FlowFixtures.flow(4));
        // Step 1: Score: Requirement 90, Testing 80, Deployment 20, Docs 10 (รวม 200)
        assertEquals(List.of("g2", "g1", "g3", "g4"), a.scores().stream().map(CategoryScore::groupId).toList());
        assertEquals(90.0, a.scores().getFirst().score());
        ParetoAnalysis p = a.pareto();
        assertNotNull(p);
        assertEquals(200.0, p.totalScore());
        assertEquals(45.0, p.points().get(0).cumulativePercent());
        assertEquals(85.0, p.points().get(1).cumulativePercent());
        // Step 2: 45% (<80) → vital, 85% แท่งที่ข้ามเส้น → vital, ที่เหลือไม่ใช่
        assertTrue(p.points().get(0).vitalFew());
        assertTrue(p.points().get(1).vitalFew());
        assertFalse(p.points().get(2).vitalFew());
        assertEquals("g2", a.recommendedGroupId());
        assertNull(a.chiSquare());
    }

    @Test
    @DisplayName("เปลี่ยนเป็น Hypothesis: ใช้ความถี่เท่านั้น (น้ำหนักไม่มีผลต่อ χ²) และแนะนำหมวดที่เด่นอย่างมีนัยสำคัญ")
    void hypothesisUsesFrequencyOnly() {
        CarFlow f = FlowFixtures.flow(4).toBuilder().technique(Technique.HYPOTHESIS).build();
        FlowAnalysis a = FlowAnalyzer.analyze(f);
        assertNull(a.pareto());
        ChiSquareResult c = a.chiSquare();
        // Step 1: observed 40/30/20/10, expected 25 → χ² = (225+25+25+225)/25 = 20
        assertEquals(20.0, c.chiSquare(), 1e-9);
        assertTrue(c.rejectH0());
        // Step 2: residual บวกมีนัยสำคัญเฉพาะ Testing (3.0) → แนะนำ g1 แม้ Requirement มี Score สูงกว่า
        assertEquals("g1", a.recommendedGroupId());
        CarFlow heavier = f.toBuilder().weights(java.util.Map.of("g1", 10.0, "g2", 1.0, "g3", 1.0, "g4", 1.0)).build();
        assertEquals(c.chiSquare(), FlowAnalyzer.analyze(heavier).chiSquare().chiSquare());
    }
}
