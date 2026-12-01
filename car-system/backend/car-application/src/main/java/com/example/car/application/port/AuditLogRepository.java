package com.example.car.application.port;

import com.example.car.domain.model.AuditEntry;

import java.util.List;

/**
 * Port สำหรับ AuditLog (เพิ่มอย่างเดียว ไม่แก้/ลบ).
 */
public interface AuditLogRepository {

    /**
     * เพิ่มบันทึก.
     *
     * @param entry บันทึก
     */
    void append(AuditEntry entry);

    /**
     * คืนบันทึกของ CAR หนึ่งใบ เรียงตามเวลา.
     *
     * @param carId รหัส CAR
     * @return รายการบันทึก
     */
    List<AuditEntry> findByCar(String carId);

    /**
     * คืนบันทึกล่าสุดทั้งระบบ.
     *
     * @param limit จำนวนสูงสุด
     * @return รายการบันทึก ล่าสุดก่อน
     */
    List<AuditEntry> recent(int limit);
}
