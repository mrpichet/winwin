package com.example.car.domain.model;

/**
 * สถานะของ CAR ตาม workflow (state machine) ของระบบ.
 * <p>เส้นทางหลัก: DRAFT → SUBMITTED → TRIAGED → ANALYZING → CAUSE_CONFIRMED → ACTION_PLANNED →
 * ACTION_APPROVED → IN_PROGRESS → EFFECTIVENESS_CHECK → CLOSED และสถานะพิเศษ REJECTED, ON_HOLD</p>
 */
public enum CarStatus {
    DRAFT("ร่าง", 0),
    SUBMITTED("ส่งแล้ว", 1),
    TRIAGED("คัดกรองแล้ว", 2),
    ANALYZING("กำลังวิเคราะห์", 3),
    CAUSE_CONFIRMED("ยืนยันสาเหตุแล้ว", 4),
    ACTION_PLANNED("วางแผนมาตรการแล้ว", 5),
    ACTION_APPROVED("อนุมัติมาตรการแล้ว", 6),
    IN_PROGRESS("กำลังดำเนินการ", 7),
    EFFECTIVENESS_CHECK("ตรวจประสิทธิผล", 8),
    CLOSED("ปิดแล้ว", 9),
    REJECTED("ไม่รับดำเนินการ", 10),
    ON_HOLD("พักไว้", 11);

    private final String thaiLabel;
    private final int order;

    /**
     * สร้างค่าคงที่สถานะ.
     *
     * @param thaiLabel ชื่อสถานะภาษาไทยสำหรับข้อความ blockers และ UI
     * @param order     ลำดับในเส้นทางหลัก (ใช้เปรียบเทียบช่วงสถานะ)
     */
    CarStatus(String thaiLabel, int order) {
        this.thaiLabel = thaiLabel;
        this.order = order;
    }

    /**
     * คืนชื่อสถานะภาษาไทย.
     *
     * @return ชื่อสถานะภาษาไทย
     */
    public String thaiLabel() {
        return thaiLabel;
    }

    /**
     * ตรวจว่าสถานะนี้อยู่ในช่วง Submitted ถึง Effectiveness Check (ช่วงที่พักไว้ได้).
     *
     * @return true ถ้าอยู่ในช่วงที่ทำ On Hold ได้
     */
    public boolean isHoldable() {
        // Step 1: ช่วงที่พักไว้ได้คือ order 1..8 ของเส้นทางหลัก
        return order >= SUBMITTED.order && order <= EFFECTIVENESS_CHECK.order;
    }

    /**
     * ตรวจว่าสถานะนี้มาก่อนสถานะ ANALYZING (ใช้กับกติกาข้อ 15 การแก้ ProblemCandidate).
     *
     * @return true ถ้าเป็น DRAFT, SUBMITTED หรือ TRIAGED
     */
    public boolean isBeforeAnalyzing() {
        // Step 1: ON_HOLD/REJECTED ไม่นับว่าก่อน Analyzing ต้องดู previousStatus แยก
        return this == DRAFT || this == SUBMITTED || this == TRIAGED;
    }

    /**
     * ตรวจว่าเป็นสถานะสิ้นสุดที่แก้ไขข้อมูลทั่วไปไม่ได้.
     *
     * @return true ถ้าเป็น CLOSED หรือ REJECTED
     */
    public boolean isReadOnly() {
        return this == CLOSED || this == REJECTED;
    }

    /**
     * ตรวจว่า CAR ยังเปิดอยู่ (ยังไม่ปิดและไม่ถูกปฏิเสธ).
     *
     * @return true ถ้ายังเปิดอยู่
     */
    public boolean isOpen() {
        return !isReadOnly();
    }
}
