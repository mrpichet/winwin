package car.domain.flow.rootcause;

import java.util.Objects;

/**
 * สาเหตุบนกิ่ง Fishbone.
 *
 * @param id       รหัส
 * @param category กิ่ง 6M
 * @param cause    สาเหตุ
 * @param source   ที่มา
 */
public record FishboneItem(String id, FishboneCategory category, String cause, ItemSource source) implements RootCauseItem {

    @Override
    public String text() {
        return cause;
    }

    @Override
    public FishboneItem withSource(ItemSource s) {
        return new FishboneItem(id, category, cause, s);
    }

    @Override
    public boolean sameContent(RootCauseItem other) {
        // Step 1: pattern matching ตามชนิด
        return other instanceof FishboneItem f && f.category == category && Objects.equals(f.cause, cause);
    }
}
