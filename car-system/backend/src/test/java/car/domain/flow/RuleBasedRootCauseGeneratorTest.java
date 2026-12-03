package car.domain.flow;

import car.domain.flow.rootcause.FishboneAnalysis;
import car.domain.flow.rootcause.FishboneCategory;
import car.domain.flow.rootcause.FishboneItem;
import car.domain.flow.rootcause.FiveWhysAnalysis;
import car.domain.flow.rootcause.FmeaAnalysis;
import car.domain.flow.rootcause.FmeaItem;
import car.domain.flow.rootcause.ItemSource;
import car.domain.flow.rootcause.PastCause;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseMerger;
import car.domain.flow.rootcause.RootCauseMethodType;
import car.domain.flow.rootcause.RootCauseRequest;
import car.domain.flow.rootcause.RootCauseSchema;
import car.domain.flow.rootcause.RuleBasedRootCauseGenerator;
import car.domain.flow.rootcause.WhyItem;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบตัวสร้างสาเหตุแบบกฎ และการกำหนด source เมื่อผู้ใช้แก้ไข.
 */
class RuleBasedRootCauseGeneratorTest {

    private final RuleBasedRootCauseGenerator gen = new RuleBasedRootCauseGenerator();

    private static RootCauseRequest req(RootCauseMethodType m, List<PastCause> past) {
        return new RootCauseRequest(m, "Testing", List.of("Defect หลุดไป UAT"), past);
    }

    @ParameterizedTest
    @EnumSource(RootCauseMethodType.class)
    @DisplayName("ทุกวิธีให้ผลที่ผ่าน schema และ source = SYSTEM_RULE")
    void validForAllMethods(RootCauseMethodType m) {
        RootCauseAnalysis a = gen.generate(req(m, List.of()));
        assertEquals(m, a.method());
        assertTrue(RootCauseSchema.validate(a).isEmpty());
        assertTrue(a.items().stream().allMatch(i -> i.source() == ItemSource.SYSTEM_RULE));
    }

    @Test
    @DisplayName("Fishbone ครบ 6M และใช้สาเหตุตามคำสำคัญ (testing)")
    void fishboneUsesTopic() {
        FishboneAnalysis a = assertInstanceOf(FishboneAnalysis.class, gen.generate(req(RootCauseMethodType.FISHBONE, List.of())));
        assertEquals(6, a.items().stream().map(FishboneItem::category).distinct().count());
        assertTrue(a.items().stream().anyMatch(i -> i.cause().contains("กรณีทดสอบ")));
    }

    @Test
    @DisplayName("สาเหตุในอดีตถูกนำมาใช้ก่อน เรียงตามความถี่ (สูงสุด 3)")
    void reusesPastCauses() {
        List<PastCause> past = List.of(new PastCause("ไม่มี regression test", "Testing", 3),
                new PastCause("ไม่มี code review", "Testing", 2), new PastCause("a", "Testing", 1), new PastCause("b", "Testing", 1));
        FishboneAnalysis fb = (FishboneAnalysis) gen.generate(req(RootCauseMethodType.FISHBONE, past));
        assertTrue(fb.items().getFirst().cause().startsWith("ไม่มี regression test"));
        assertEquals(6 + 3, fb.items().size());
        FiveWhysAnalysis w = (FiveWhysAnalysis) gen.generate(req(RootCauseMethodType.FIVE_WHYS, past));
        assertEquals(5, w.items().size());
        assertEquals("ไม่มี regression test", w.items().getLast().answer());
        FmeaAnalysis f = (FmeaAnalysis) gen.generate(req(RootCauseMethodType.FMEA, past));
        assertEquals(7 * 7 * 5, f.items().getFirst().rpn());
    }

    @Test
    @DisplayName("Merger: แก้ไข → USER_EDITED, เพิ่ม → USER_ADDED, ไม่แก้ → คง SYSTEM_RULE (ไม่เชื่อ source จาก client)")
    void mergerAssignsSources() {
        FiveWhysAnalysis sys = (FiveWhysAnalysis) gen.generate(req(RootCauseMethodType.FIVE_WHYS, List.of()));
        List<WhyItem> edited = new ArrayList<>();
        edited.add(sys.items().get(0).withSource(ItemSource.USER_ADDED));
        WhyItem w2 = sys.items().get(1);
        edited.add(new WhyItem(w2.id(), w2.level(), w2.question(), "คำตอบใหม่", ItemSource.SYSTEM_RULE));
        edited.add(new WhyItem("new-1", 3, "ทำไม?", "เพิ่มเอง", ItemSource.SYSTEM_RULE));
        RootCauseAnalysis merged = RootCauseMerger.merge(sys, new FiveWhysAnalysis(edited));
        assertEquals(ItemSource.SYSTEM_RULE, merged.items().get(0).source());
        assertEquals(ItemSource.USER_EDITED, merged.items().get(1).source());
        assertEquals(ItemSource.USER_ADDED, merged.items().get(2).source());
    }

    @Test
    @DisplayName("Schema: FMEA S/O/D ต้องอยู่ 1–10, Fishbone ต้องมีกิ่ง")
    void schema() {
        assertTrue(!RootCauseSchema.validate(new FmeaAnalysis(List.of(
                new FmeaItem("1", "f", "e", "c", 0, 5, 11, ItemSource.USER_ADDED)))).isEmpty());
        assertTrue(!RootCauseSchema.validate(new FishboneAnalysis(List.of(
                new FishboneItem("1", null, "c", ItemSource.USER_ADDED)))).isEmpty());
        assertTrue(RootCauseSchema.validate(new FishboneAnalysis(List.of(
                new FishboneItem("1", FishboneCategory.MAN, "c", ItemSource.USER_ADDED)))).isEmpty());
    }
}
