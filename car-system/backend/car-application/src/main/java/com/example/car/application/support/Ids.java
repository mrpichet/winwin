package com.example.car.application.support;

import java.util.UUID;

/**
 * สร้างรหัสภายในแบบสุ่ม.
 */
public final class Ids {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private Ids() {
    }

    /**
     * สร้างรหัสใหม่พร้อม prefix.
     *
     * @param prefix คำนำหน้า เช่น "car", "act"
     * @return รหัสใหม่ เช่น car-1a2b3c4d5e6f
     */
    public static String next(String prefix) {
        // Step 1: ใช้ UUID แบบสุ่ม ตัดเหลือ 12 ตัวอักษรซึ่งเพียงพอสำหรับข้อมูลระดับนี้
        return prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }
}
