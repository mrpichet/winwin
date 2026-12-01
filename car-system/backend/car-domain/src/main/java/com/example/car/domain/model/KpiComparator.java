package com.example.car.domain.model;

/**
 * ตัวเปรียบเทียบเกณฑ์ผ่าน/ไม่ผ่านของ KPI.
 */
public enum KpiComparator {
    LTE("น้อยกว่าหรือเท่ากับ"),
    GTE("มากกว่าหรือเท่ากับ"),
    LT("น้อยกว่า"),
    GT("มากกว่า");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    KpiComparator(String thaiLabel) {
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
