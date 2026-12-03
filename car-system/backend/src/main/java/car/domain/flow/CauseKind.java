package car.domain.flow;

/**
 * ประเภทสาเหตุที่ยืนยัน (ขั้นที่ 7).
 */
public enum CauseKind {
    /** สาเหตุที่ทำให้ปัญหาเกิดขึ้น */
    OCCURRENCE("สาเหตุที่ทำให้เกิด (Occurrence)"),
    /** สาเหตุที่ทำให้ปัญหาหลุดรอดการตรวจจับ */
    ESCAPE("สาเหตุที่หลุดรอด/ตรวจไม่พบ (Escape/Detection)");

    private final String thaiLabel;

    CauseKind(String thaiLabel) {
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
