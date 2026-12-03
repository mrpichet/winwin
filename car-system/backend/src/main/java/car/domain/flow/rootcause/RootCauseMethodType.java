package car.domain.flow.rootcause;

/**
 * วิธีวิเคราะห์สาเหตุราก (ขั้นที่ 6).
 */
public enum RootCauseMethodType {
    FISHBONE("Fishbone (6M)"),
    FIVE_WHYS("5 Whys"),
    FMEA("FMEA");

    private final String label;

    RootCauseMethodType(String label) {
        this.label = label;
    }

    /**
     * ชื่อที่แสดง.
     *
     * @return ชื่อ
     */
    public String label() {
        return label;
    }
}
