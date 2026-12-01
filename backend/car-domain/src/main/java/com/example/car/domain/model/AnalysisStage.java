package com.example.car.domain.model;

/**
 * ขั้นตอนที่ใช้วิธีวิเคราะห์.
 */
public enum AnalysisStage {
    PROBLEM_SELECTION("คัดเลือกปัญหา"),
    DEFECT_GROUPING("จัดกลุ่มข้อบกพร่อง"),
    ROOT_CAUSE("หาสาเหตุ"),
    CAUSE_CONFIRMATION("ยืนยันสาเหตุ"),
    EFFECTIVENESS("ตรวจประสิทธิผล");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    AnalysisStage(String thaiLabel) {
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
