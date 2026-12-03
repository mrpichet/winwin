package car.domain.flow.rootcause;

/**
 * รายการสาเหตุหนึ่งรายการ (sealed: Fishbone / 5 Whys / FMEA).
 */
public sealed interface RootCauseItem permits FishboneItem, WhyItem, FmeaItem {

    /**
     * รหัสรายการ (คงเดิมเมื่อแก้ไข เพื่อเทียบกับค่าระบบ).
     *
     * @return รหัส
     */
    String id();

    /**
     * ที่มา.
     *
     * @return ที่มา
     */
    ItemSource source();

    /**
     * ข้อความสาเหตุหลักของรายการ (ใช้ในขั้นที่ 7).
     *
     * @return ข้อความ
     */
    String text();

    /**
     * สำเนาที่เปลี่ยนที่มา.
     *
     * @param source ที่มาใหม่
     * @return สำเนา
     */
    RootCauseItem withSource(ItemSource source);

    /**
     * เนื้อหาเหมือนกันหรือไม่ (ไม่สนรหัสและที่มา).
     *
     * @param other รายการอื่น
     * @return true ถ้าเนื้อหาเหมือนกัน
     */
    boolean sameContent(RootCauseItem other);
}
