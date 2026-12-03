package car.domain.flow.rootcause;

import java.util.Objects;

/**
 * หนึ่งขั้นในห่วงโซ่ 5 Whys.
 *
 * @param id       รหัส
 * @param level    ลำดับ "ทำไม" (1–5)
 * @param question คำถาม
 * @param answer   คำตอบ (สาเหตุของขั้นนี้)
 * @param source   ที่มา
 */
public record WhyItem(String id, int level, String question, String answer, ItemSource source) implements RootCauseItem {

    @Override
    public String text() {
        return answer;
    }

    @Override
    public WhyItem withSource(ItemSource s) {
        return new WhyItem(id, level, question, answer, s);
    }

    @Override
    public boolean sameContent(RootCauseItem other) {
        return other instanceof WhyItem w && w.level == level && Objects.equals(w.question, question)
                && Objects.equals(w.answer, answer);
    }
}
