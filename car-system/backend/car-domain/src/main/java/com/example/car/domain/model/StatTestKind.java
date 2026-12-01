package com.example.car.domain.model;

/**
 * ชนิดการวิเคราะห์ทางสถิติที่คำนวณในระบบ.
 */
public enum StatTestKind {
    DESCRIPTIVE("สถิติเชิงพรรณนา + ช่วงความเชื่อมั่น"),
    TWO_SAMPLE_T("เปรียบเทียบก่อน–หลัง (Welch t-test)"),
    PAIRED_T("เปรียบเทียบก่อน–หลังแบบจับคู่ (paired t-test)"),
    CORRELATION("สหสัมพันธ์และถดถอยเชิงเส้นอย่างง่าย");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    StatTestKind(String thaiLabel) {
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
