package com.example.car.application.port;

import com.example.car.domain.model.Channel;
import com.example.car.domain.model.User;

import java.util.Optional;

/**
 * Interface เดียวสำหรับเข้าถึงผู้กระทำ (actor).
 * <p>เวอร์ชันนี้ยังไม่มี Authentication: implementation ใน car-api อ่าน actor จาก HTTP session ที่ตั้งผ่าน
 * {@code PUT /api/v1/session/actor}. เมื่อเพิ่ม Authentication จริง ให้เปลี่ยน implementation ให้อ่านจาก
 * SecurityContext แทน โดยไม่ต้องแก้ชั้น Application/Domain.</p>
 */
public interface CurrentUserService {

    /**
     * ผู้กระทำปัจจุบัน.
     *
     * @return ผู้ใช้ (ถ้าเลือกไว้แล้ว)
     */
    Optional<User> currentUser();

    /**
     * ช่องทางของคำขอปัจจุบัน (UI/API/MCP) สำหรับบันทึกใน AuditLog.
     *
     * @return ช่องทาง
     */
    Channel channel();

    /**
     * ถ้าผู้กระทำคือ AI (MCP) ให้คืนรหัสผู้ใช้ที่ AI ทำในนาม (เตรียมไว้สำหรับอนาคต).
     *
     * @return รหัสผู้ใช้ที่ AI ทำในนาม
     */
    default Optional<String> onBehalfOf() {
        return Optional.empty();
    }
}
