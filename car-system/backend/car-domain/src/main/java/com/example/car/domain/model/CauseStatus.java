package com.example.car.domain.model;

/**
 * สถานะของสาเหตุ (Cause).
 */
public enum CauseStatus {
    HYPOTHESIS("สมมติฐาน"),
    PENDING_CONFIRMATION("รอยืนยัน"),
    CONFIRMED("ยืนยันแล้ว"),
    REJECTED("ตัดออก");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    CauseStatus(String thaiLabel) {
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
