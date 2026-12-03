package car.domain.flow.rootcause;

/**
 * กิ่งของ Fishbone แบบ 6M.
 */
public enum FishboneCategory {
    MAN("คน (Man)"),
    MACHINE("เครื่องมือ/ระบบ (Machine)"),
    METHOD("วิธีการ/กระบวนการ (Method)"),
    MATERIAL("ข้อมูล/วัตถุดิบ (Material)"),
    MEASUREMENT("การวัด (Measurement)"),
    ENVIRONMENT("สภาพแวดล้อม (Environment)");

    private final String thaiLabel;

    FishboneCategory(String thaiLabel) {
        this.thaiLabel = thaiLabel;
    }

    /**
     * ชื่อภาษาไทย.
     *
     * @return ชื่อ
     */
    public String thaiLabel() {
        return thaiLabel;
    }
}
