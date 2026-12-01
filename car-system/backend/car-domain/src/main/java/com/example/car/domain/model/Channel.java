package com.example.car.domain.model;

/**
 * ช่องทางที่ทำให้เกิดการเปลี่ยนแปลง (บันทึกใน AuditLog) เตรียมไว้สำหรับ MCP ในอนาคต.
 */
public enum Channel {
    UI("หน้าเว็บ"),
    API("REST API"),
    MCP("AI ผ่าน MCP ในนามผู้ใช้"),
    SYSTEM("ระบบ");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    Channel(String thaiLabel) {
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
