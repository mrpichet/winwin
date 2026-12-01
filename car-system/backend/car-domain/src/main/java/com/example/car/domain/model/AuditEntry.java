package com.example.car.domain.model;

import java.time.OffsetDateTime;

/**
 * บันทึก AuditLog หนึ่งรายการ (กติกาข้อ 10).
 *
 * @param id        รหัส
 * @param at        เวลา
 * @param actorId   รหัสผู้กระทำ
 * @param actorName ชื่อผู้กระทำ ณ เวลานั้น
 * @param channel   ช่องทาง (UI/API/MCP/SYSTEM)
 * @param onBehalfOf ถ้าผู้กระทำคือ AI (MCP) ระบุผู้ใช้ที่ AI ทำในนาม (อาจเป็น null)
 * @param carId     รหัส CAR (null ถ้าเป็นการตั้งค่า)
 * @param carCode   CAR Code ณ เวลานั้น
 * @param action    ชนิดการกระทำ เช่น TRANSITION, CAUSE_CONFIRMED
 * @param detail    รายละเอียดภาษาไทย
 */
public record AuditEntry(String id, OffsetDateTime at, String actorId, String actorName, Channel channel,
                         String onBehalfOf, String carId, String carCode, String action, String detail) {
}
