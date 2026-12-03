package car.domain.flow.rootcause;

import java.util.List;

/**
 * ผลวิเคราะห์แบบ Fishbone 6M.
 *
 * @param items รายการ
 */
public record FishboneAnalysis(List<FishboneItem> items) implements RootCauseAnalysis {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public FishboneAnalysis {
        items = items == null ? List.of() : List.copyOf(items);
    }

    @Override
    public RootCauseMethodType method() {
        return RootCauseMethodType.FISHBONE;
    }
}
