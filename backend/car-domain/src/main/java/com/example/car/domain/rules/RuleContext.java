package com.example.car.domain.rules;

import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.User;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Optional;

/**
 * บริบทที่กติกาต้องใช้ (ค่าตั้ง เวลา ผู้กระทำ) ส่งเข้ามาเพื่อให้ CarRules เป็นฟังก์ชันล้วน ทดสอบได้.
 *
 * @param settings การตั้งค่าและข้อมูลอ้างอิง
 * @param now      เวลาปัจจุบัน
 * @param actor    ผู้กระทำ (อาจเป็น null ถ้ายังไม่เลือก)
 */
public record RuleContext(Settings settings, OffsetDateTime now, User actor) {

    /**
     * หาผู้ใช้จากรหัส.
     *
     * @param id รหัสผู้ใช้
     * @return ผู้ใช้ (ถ้าพบ)
     */
    public Optional<User> user(String id) {
        if (id == null) {
            return Optional.empty();
        }
        return settings.getUsers().stream().filter(u -> u.id().equals(id)).findFirst();
    }

    /**
     * หาวิธีวิเคราะห์จากรหัส.
     *
     * @param id รหัสวิธี
     * @return วิธีวิเคราะห์ (ถ้าพบ)
     */
    public Optional<AnalysisMethod> method(String id) {
        return settings.getAnalysisMethods().stream().filter(m -> m.id().equals(id)).findFirst();
    }

    /**
     * วันที่ปัจจุบันตามโซนเวลาของ now.
     *
     * @return วันที่ปัจจุบัน
     */
    public LocalDate today() {
        return now.toLocalDate();
    }

    /**
     * ชื่อผู้ใช้สำหรับข้อความ (ถ้าไม่พบคืนรหัส).
     *
     * @param id รหัสผู้ใช้
     * @return ชื่อผู้ใช้
     */
    public String userName(String id) {
        return user(id).map(User::name).orElse(id == null ? "-" : id);
    }
}
