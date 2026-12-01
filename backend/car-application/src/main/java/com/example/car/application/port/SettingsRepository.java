package com.example.car.application.port;

import com.example.car.domain.model.Settings;

/**
 * Port สำหรับเก็บการตั้งค่าและข้อมูลอ้างอิง.
 */
public interface SettingsRepository {

    /**
     * โหลดการตั้งค่า (สำเนา).
     *
     * @return การตั้งค่า
     */
    Settings load();

    /**
     * บันทึกการตั้งค่าแบบ optimistic concurrency.
     *
     * @param settings        การตั้งค่าที่แก้แล้ว
     * @param expectedVersion เวอร์ชันที่อ่านมา
     * @return สำเนาการตั้งค่าที่บันทึกแล้ว
     */
    Settings save(Settings settings, long expectedVersion);
}
