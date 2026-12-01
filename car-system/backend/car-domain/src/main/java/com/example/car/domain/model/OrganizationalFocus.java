package com.example.car.domain.model;

/**
 * Organizational Focus เช่น Review Effectiveness (รายการอ้างอิงที่แก้ได้ในหน้าตั้งค่า).
 *
 * @param id          รหัส
 * @param name        ชื่อ
 * @param description คำอธิบาย
 * @param active      ยังใช้งานอยู่หรือไม่
 */
public record OrganizationalFocus(String id, String name, String description, boolean active) {
}
