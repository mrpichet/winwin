package com.example.car.domain.model;

/**
 * โครงการ (รายการอ้างอิงที่แก้ได้ในหน้าตั้งค่า).
 *
 * @param code   รหัสโครงการ
 * @param name   ชื่อโครงการ
 * @param active ยังใช้งานอยู่หรือไม่
 */
public record Project(String code, String name, boolean active) {
}
