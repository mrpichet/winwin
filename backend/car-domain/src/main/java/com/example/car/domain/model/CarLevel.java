package com.example.car.domain.model;

/**
 * ระดับ CAR (CAR Level).
 */
public enum CarLevel {
    ORGANIZATION("ระดับองค์กร (Organization)"),
    PROJECT("ระดับโครงการ (Project)");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    CarLevel(String thaiLabel) {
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
