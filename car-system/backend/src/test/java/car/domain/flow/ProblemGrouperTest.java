package car.domain.flow;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบการเสนอกลุ่มปัญหา.
 */
class ProblemGrouperTest {

    private static FlowProblem p(String id, String name, String category, int freq) {
        // Avoid the legacy-shape cleanup triggered when name equals description and category is set.
        return new FlowProblem(id, name, category, "PRJ-A", "PRJ-A", null, freq, 1);
    }

    @Test
    @DisplayName("หมวดที่สะกดต่างกันเล็กน้อยถูกรวม และชื่อกลุ่มคือหมวดที่พบบ่อยสุด")
    void mergesSimilarCategories() {
        List<ProblemGroup> g = ProblemGrouper.suggest(List.of(
                p("1", "Defect หลุด", "Testing", 5),
                p("2", "Test ไม่ครอบคลุม", "testing", 3),
                p("3", "Requirement ไม่ชัด", "Requirement", 4),
                p("4", "Requirement เปลี่ยน", "Requirement เปลี่ยน", 2),
                p("5", "Defect UAT", "Testing", 1)), "g");
        assertEquals(2, g.size());
        assertEquals("Testing", g.get(0).name());
        assertEquals(List.of("1", "2", "5"), g.get(0).problemIds());
        assertEquals("Requirement", g.get(1).name());
        assertTrue(g.stream().allMatch(x -> x.origin() == GroupOrigin.SYSTEM));
    }

    @Test
    @DisplayName("ปัญหาไม่มีหมวดผูกกับกลุ่มที่ข้อความคล้ายที่สุด หรือแยกกลุ่มใหม่")
    void uncategorized() {
        List<ProblemGroup> g = ProblemGrouper.suggest(List.of(
                p("1", "Deploy ล้มเหลว", "Deployment", 5),
                p("2", "Deploy ล้มเหลวบน production", "", 2),
                p("3", "ลูกค้าโทรตามงาน", "", 1)), "g");
        assertEquals(2, g.size());
        assertEquals(List.of("1", "2"), g.get(0).problemIds());
        assertEquals("ลูกค้าโทรตามงาน", g.get(1).name());
    }

    @Test
    @DisplayName("ความคล้าย bigram ใช้กับภาษาไทยได้")
    void thaiSimilarity() {
        assertEquals(1.0, TextSimilarity.similarity("ทดสอบ ไม่ครบ", "ทดสอบไม่ครบ"));
        assertTrue(TextSimilarity.similarity("ทดสอบไม่ครบ", "ทดสอบไม่ครอบคลุม") > 0.3);
        assertEquals(0.0, TextSimilarity.similarity("", "abc"));
    }
}
