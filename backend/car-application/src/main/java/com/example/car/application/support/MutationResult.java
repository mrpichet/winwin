package com.example.car.application.support;

import com.example.car.domain.model.Car;

import java.util.List;

/**
 * ผลของคำสั่งที่แก้ไข CAR: CAR หลังบันทึก (version ใหม่) และคำเตือนที่ไม่บล็อก.
 *
 * @param car      CAR หลังบันทึก
 * @param warnings คำเตือน
 */
public record MutationResult(Car car, List<String> warnings) {

    /**
     * สร้างผลพร้อมทำสำเนารายการคำเตือน.
     *
     * @param car      CAR
     * @param warnings คำเตือน
     */
    public MutationResult {
        warnings = warnings == null ? List.of() : List.copyOf(warnings);
    }
}
