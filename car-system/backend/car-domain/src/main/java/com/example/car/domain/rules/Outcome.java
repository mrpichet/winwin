package com.example.car.domain.rules;

import java.util.List;

/**
 * ผลลัพธ์ของคำสั่งที่อาจถูกกติกาบล็อก (sealed interface: มีได้แค่ Ok หรือ Blocked).
 *
 * @param <T> ชนิดค่าที่ได้เมื่อสำเร็จ
 */
public sealed interface Outcome<T> permits Outcome.Ok, Outcome.Blocked {

    /**
     * สำเร็จ.
     *
     * @param value    ค่าที่ได้
     * @param warnings คำเตือน
     * @param <T>      ชนิดค่า
     */
    record Ok<T>(T value, List<String> warnings) implements Outcome<T> {
    }

    /**
     * ถูกบล็อกโดยกติกา.
     *
     * @param blockers สิ่งที่ยังขาด
     * @param warnings คำเตือน
     * @param <T>      ชนิดค่า
     */
    record Blocked<T>(List<String> blockers, List<String> warnings) implements Outcome<T> {
    }

    /**
     * แปลง RuleResult เป็น Outcome.
     *
     * @param rule  ผลตรวจกติกา
     * @param value ค่าที่จะคืนถ้าอนุญาต
     * @param <T>   ชนิดค่า
     * @return Ok หรือ Blocked
     */
    static <T> Outcome<T> from(RuleResult rule, T value) {
        return rule.allowed() ? new Ok<>(value, rule.warnings()) : new Blocked<>(rule.blockers(), rule.warnings());
    }
}
