package com.example.car.domain.model;

/**
 * บทบาทของผู้ใช้ ผู้ใช้หนึ่งคนมีได้หลายบทบาท.
 */
public enum Role {
    REPORTER("ผู้รายงาน (Reporter)"),
    ANALYST("ผู้วิเคราะห์ (Analyst)"),
    REVIEWER("ผู้ทบทวน (Reviewer)"),
    ACTION_OWNER("ผู้รับผิดชอบมาตรการ (Action Owner)"),
    ADMIN("ผู้ดูแลระบบ (Admin)"),
    EPG("ผู้ทบทวนระดับองค์กร (EPG)"),
    PM("ผู้ทบทวนระดับโครงการ (PM)");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    Role(String thaiLabel) {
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
