package com.example.car.domain.model;

/**
 * ผลการทบทวนการตรวจประสิทธิผลโดยผู้ทบทวน.
 */
public enum Verdict {
    PENDING("รอผู้ทบทวน"),
    PASS("ผ่าน"),
    FAIL("ไม่ผ่าน");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    Verdict(String thaiLabel) {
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
