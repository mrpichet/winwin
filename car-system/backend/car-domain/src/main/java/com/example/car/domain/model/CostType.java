package com.example.car.domain.model;

/**
 * ประเภทต้นทุน.
 */
public enum CostType {
    PROBLEM("ต้นทุนปัญหา (COPQ)"),
    ACTION("ต้นทุนมาตรการ");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    CostType(String thaiLabel) {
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
