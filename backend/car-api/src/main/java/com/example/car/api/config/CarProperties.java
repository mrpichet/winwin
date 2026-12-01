package com.example.car.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * ค่าตั้งของระบบจาก application.properties หรือ environment variable
 * (เช่น CAR_DATA_FILE, CAR_DATA_BACKUP_COUNT, CAR_TIMEZONE).
 *
 * @param data     ตั้งค่าไฟล์ข้อมูล
 * @param timezone โซนเวลาของธุรกิจ (ค่าเริ่มต้น Asia/Bangkok)
 */
@ConfigurationProperties(prefix = "car")
public record CarProperties(Data data, String timezone) {

    /**
     * ตั้งค่าไฟล์ JSON snapshot.
     *
     * @param file        path ของไฟล์ข้อมูล
     * @param backupCount จำนวนไฟล์สำรองที่เก็บไว้ล่าสุด
     */
    public record Data(String file, Integer backupCount) {
    }

    /**
     * ใส่ค่าเริ่มต้นให้ค่าที่ไม่ได้กำหนด.
     *
     * @param data     ตั้งค่าไฟล์ข้อมูล
     * @param timezone โซนเวลา
     */
    public CarProperties {
        // Step 1: ค่าเริ่มต้นที่ปลอดภัยสำหรับการรันบนเครื่องผู้ใช้
        if (data == null) {
            data = new Data(null, null);
        }
        if (data.file() == null || data.file().isBlank()) {
            data = new Data("./data/car-data.json", data.backupCount());
        }
        if (data.backupCount() == null || data.backupCount() < 1) {
            data = new Data(data.file(), 10);
        }
        // Step 2: โซนเวลาเริ่มต้นเป็นกรุงเทพฯ
        if (timezone == null || timezone.isBlank()) {
            timezone = "Asia/Bangkok";
        }
    }
}
