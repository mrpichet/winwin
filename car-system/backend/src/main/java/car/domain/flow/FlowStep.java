package car.domain.flow;

/**
 * ขั้นตอนทั้ง 9 ของ CAR Flow (ใช้ร่วมกันทั้ง Organization CAR และ Project CAR).
 */
public enum FlowStep {
    SCOPE(1, "ขอบเขตและเทคนิค"),
    PROBLEMS(2, "ตารางปัญหา"),
    GROUPING(3, "จัดกลุ่มปัญหา"),
    CALCULATION(4, "คำนวณและวิเคราะห์"),
    SELECTION(5, "เลือกปัญหาที่จะแก้"),
    ROOT_CAUSE(6, "วิเคราะห์สาเหตุราก"),
    CAUSES(7, "ยืนยันสาเหตุ"),
    ACTIONS(8, "มาตรการแก้ไข"),
    EFFECTIVENESS(9, "ตรวจประสิทธิผล");

    private final int number;
    private final String thaiLabel;

    FlowStep(int number, String thaiLabel) {
        this.number = number;
        this.thaiLabel = thaiLabel;
    }

    /**
     * ลำดับขั้น 1–9.
     *
     * @return ลำดับขั้น
     */
    public int number() {
        return number;
    }

    /**
     * ชื่อขั้นภาษาไทย.
     *
     * @return ชื่อ
     */
    public String thaiLabel() {
        return thaiLabel;
    }
}
