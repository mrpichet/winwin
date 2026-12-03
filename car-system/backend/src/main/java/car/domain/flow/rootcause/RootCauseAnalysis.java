package car.domain.flow.rootcause;

import java.util.List;

/**
 * ผลวิเคราะห์สาเหตุรากตามวิธีที่เลือก (sealed interface: Fishbone / 5 Whys / FMEA).
 */
public sealed interface RootCauseAnalysis permits FishboneAnalysis, FiveWhysAnalysis, FmeaAnalysis {

    /**
     * วิธีวิเคราะห์.
     *
     * @return วิธี
     */
    RootCauseMethodType method();

    /**
     * รายการทั้งหมด.
     *
     * @return รายการ
     */
    List<? extends RootCauseItem> items();

    /**
     * สร้างผลวิเคราะห์ชนิดที่ถูกต้องจากรายการ (ตรวจชนิดรายการให้ตรงกับวิธี).
     *
     * @param method วิธี
     * @param items  รายการ
     * @return ผลวิเคราะห์
     * @throws IllegalArgumentException ถ้ามีรายการผิดชนิด
     */
    static RootCauseAnalysis of(RootCauseMethodType method, List<? extends RootCauseItem> items) {
        // Step 1: switch expression + pattern matching แยกชนิด
        return switch (method) {
            case FISHBONE -> new FishboneAnalysis(cast(items, FishboneItem.class));
            case FIVE_WHYS -> new FiveWhysAnalysis(cast(items, WhyItem.class));
            case FMEA -> new FmeaAnalysis(cast(items, FmeaItem.class));
        };
    }

    private static <T extends RootCauseItem> List<T> cast(List<? extends RootCauseItem> items, Class<T> type) {
        return items.stream().map(i -> {
            if (!type.isInstance(i)) {
                throw new IllegalArgumentException("รายการ " + i.id() + " ไม่ตรงกับวิธีวิเคราะห์");
            }
            return type.cast(i);
        }).toList();
    }
}
