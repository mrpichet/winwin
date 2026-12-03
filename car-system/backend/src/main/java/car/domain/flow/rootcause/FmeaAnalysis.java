package car.domain.flow.rootcause;

import java.util.List;

/**
 * ผลวิเคราะห์แบบ FMEA.
 *
 * @param items รายการ
 */
public record FmeaAnalysis(List<FmeaItem> items) implements RootCauseAnalysis {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public FmeaAnalysis {
        items = items == null ? List.of() : List.copyOf(items);
    }

    @Override
    public RootCauseMethodType method() {
        return RootCauseMethodType.FMEA;
    }
}
