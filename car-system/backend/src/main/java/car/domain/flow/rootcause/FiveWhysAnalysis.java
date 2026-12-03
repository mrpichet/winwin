package car.domain.flow.rootcause;

import java.util.List;

/**
 * ผลวิเคราะห์แบบ 5 Whys (เรียงตาม level).
 *
 * @param items รายการ
 */
public record FiveWhysAnalysis(List<WhyItem> items) implements RootCauseAnalysis {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public FiveWhysAnalysis {
        items = items == null ? List.of() : List.copyOf(items);
    }

    @Override
    public RootCauseMethodType method() {
        return RootCauseMethodType.FIVE_WHYS;
    }
}
