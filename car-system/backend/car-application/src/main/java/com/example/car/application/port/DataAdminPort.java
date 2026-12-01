package com.example.car.application.port;

/**
 * Port สำหรับงานดูแลข้อมูล (รีเซ็ตเป็นข้อมูลตัวอย่าง พร้อมสำรองไฟล์ก่อน).
 */
public interface DataAdminPort {

    /**
     * สำรองไฟล์ปัจจุบันแล้วแทนที่ข้อมูลทั้งหมดด้วย seed data.
     *
     * @return ชื่อไฟล์สำรองที่สร้าง (หรือ null ถ้ายังไม่มีไฟล์เดิม)
     */
    String resetToSeed();
}
