package com.example.car.domain.error;

/**
 * เวอร์ชันไม่ตรง: มีผู้อื่นแก้ไขข้อมูลไปแล้ว (แปลงเป็น HTTP 409).
 */
public class VersionConflictException extends RuntimeException {

    private final long currentVersion;

    /**
     * สร้าง exception.
     *
     * @param expected       เวอร์ชันที่ผู้เรียกส่งมา
     * @param currentVersion เวอร์ชันปัจจุบันในระบบ
     */
    public VersionConflictException(long expected, long currentVersion) {
        super("ข้อมูลถูกแก้ไขโดยผู้อื่นแล้ว (เวอร์ชันที่ส่งมา " + expected + " แต่ปัจจุบันเป็น " + currentVersion + ")");
        this.currentVersion = currentVersion;
    }

    /**
     * คืนเวอร์ชันปัจจุบัน.
     *
     * @return เวอร์ชันปัจจุบัน
     */
    public long currentVersion() {
        return currentVersion;
    }
}
