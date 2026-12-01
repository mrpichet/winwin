package com.example.car.domain.model;

/**
 * รูปแบบปีที่แสดงใน UI.
 */
public enum YearFormat {
    BE("พุทธศักราช (พ.ศ.)"),
    CE("คริสต์ศักราช (ค.ศ.)");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    YearFormat(String thaiLabel) {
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
