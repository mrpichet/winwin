package car.infrastructure.store;

import car.domain.model.AuditEntry;
import car.domain.model.Car;
import car.domain.model.Settings;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * โครงสร้างไฟล์ JSON ที่บันทึกสถานะทั้งระบบ.
 *
 * @param schemaVersion เวอร์ชันโครงสร้างไฟล์ (ใช้ตัดสินว่าต้อง migrate หรือไม่)
 * @param savedAt       เวลาบันทึก
 * @param settings      การตั้งค่าและข้อมูลอ้างอิง
 * @param cars          CAR ทั้งหมด
 * @param auditLog      AuditLog ทั้งหมด
 */
public record Snapshot(int schemaVersion, OffsetDateTime savedAt, Settings settings, List<Car> cars,
                       List<AuditEntry> auditLog) {

    /** schemaVersion ปัจจุบันของโค้ด */
    public static final int CURRENT_SCHEMA_VERSION = 3;

    /**
     * สร้าง snapshot พร้อมทำสำเนารายการ.
     *
     * @param schemaVersion เวอร์ชันโครงสร้าง
     * @param savedAt       เวลาบันทึก
     * @param settings      การตั้งค่า
     * @param cars          CAR
     * @param auditLog      AuditLog
     */
    public Snapshot {
        cars = cars == null ? List.of() : List.copyOf(cars);
        auditLog = auditLog == null ? List.of() : List.copyOf(auditLog);
    }
}
