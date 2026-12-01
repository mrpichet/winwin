package com.example.car.domain.model;

/**
 * สถานะของมาตรการ (Corrective Action).
 */
public enum ActionStatus {
    PLANNED("วางแผน"),
    IN_PROGRESS("กำลังดำเนินการ"),
    DONE("ดำเนินการเสร็จ (ยังไม่ตรวจประสิทธิผล)"),
    VERIFIED_PASS("ตรวจประสิทธิผลผ่าน"),
    VERIFIED_FAIL("ตรวจประสิทธิผลไม่ผ่าน"),
    REPLANNED("ไม่ผ่านและถูกแทนด้วยมาตรการใหม่ (เก็บเป็นประวัติ)");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    ActionStatus(String thaiLabel) {
        this.thaiLabel = thaiLabel;
    }

    /**
     * คืนชื่อภาษาไทย.
     *
     * @return ชื่อภาษาไทย
     */
    public String thaiLabel() {
        return thaiLabel;
    }
}
