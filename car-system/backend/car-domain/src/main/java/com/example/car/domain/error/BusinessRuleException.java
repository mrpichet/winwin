package com.example.car.domain.error;

import java.util.List;

/**
 * ติดกติกาธุรกิจ (แปลงเป็น HTTP 422 พร้อม blockers ภาษาไทย).
 */
public class BusinessRuleException extends RuntimeException {

    private final transient List<String> blockers;
    private final transient List<String> warnings;

    /**
     * สร้าง exception.
     *
     * @param blockers สิ่งที่ยังขาด/ขัดกติกา (ภาษาไทย)
     * @param warnings คำเตือนที่ไม่บล็อก
     */
    public BusinessRuleException(List<String> blockers, List<String> warnings) {
        super(String.join("; ", blockers));
        this.blockers = List.copyOf(blockers);
        this.warnings = warnings == null ? List.of() : List.copyOf(warnings);
    }

    /**
     * สร้าง exception จากข้อความเดียว.
     *
     * @param blocker ข้อความ
     */
    public BusinessRuleException(String blocker) {
        this(List.of(blocker), List.of());
    }

    /**
     * คืน blockers.
     *
     * @return รายการ blockers
     */
    public List<String> blockers() {
        return blockers;
    }

    /**
     * คืนคำเตือน.
     *
     * @return รายการคำเตือน
     */
    public List<String> warnings() {
        return warnings;
    }
}
