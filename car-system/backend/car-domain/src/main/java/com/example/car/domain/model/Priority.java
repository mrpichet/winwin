package com.example.car.domain.model;

/**
 * ระดับความสำคัญ/ความรุนแรงของ CAR ใช้กำหนดจำนวนวันแจ้งเตือนล่วงหน้าแยกตามระดับได้.
 */
public enum Priority {
    LOW("ต่ำ"),
    MEDIUM("ปานกลาง"),
    HIGH("สูง"),
    CRITICAL("วิกฤต");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    Priority(String thaiLabel) {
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
