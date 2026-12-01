package com.example.car.domain.rules;

import java.util.ArrayList;
import java.util.List;

/**
 * ผลการตรวจกติกา: allowed = ไม่มี blockers. blockers เป็นข้อความภาษาไทยบอกสิ่งที่ยังขาด
 * ส่วน warnings เป็นคำเตือนที่ไม่บล็อก (เช่น กติกาข้อ 14, 16).
 *
 * @param allowed  อนุญาตหรือไม่
 * @param blockers สิ่งที่ยังขาด
 * @param warnings คำเตือน
 */
public record RuleResult(boolean allowed, List<String> blockers, List<String> warnings) {

    /**
     * สร้างผลพร้อมทำสำเนารายการ.
     *
     * @param allowed  อนุญาตหรือไม่
     * @param blockers blockers
     * @param warnings คำเตือน
     */
    public RuleResult {
        blockers = blockers == null ? List.of() : List.copyOf(blockers);
        warnings = warnings == null ? List.of() : List.copyOf(warnings);
    }

    /**
     * สร้างผลจาก blockers และ warnings (allowed เมื่อ blockers ว่าง).
     *
     * @param blockers blockers
     * @param warnings คำเตือน
     * @return ผลการตรวจ
     */
    public static RuleResult of(List<String> blockers, List<String> warnings) {
        return new RuleResult(blockers.isEmpty(), blockers, warnings);
    }

    /**
     * ผลที่อนุญาตและไม่มีคำเตือน.
     *
     * @return ผลที่อนุญาต
     */
    public static RuleResult ok() {
        return new RuleResult(true, List.of(), List.of());
    }

    /**
     * ผลที่ถูกบล็อกด้วยข้อความเดียว.
     *
     * @param blocker ข้อความ
     * @return ผลที่ไม่อนุญาต
     */
    public static RuleResult blocked(String blocker) {
        return new RuleResult(false, List.of(blocker), List.of());
    }

    /**
     * รวมผลสองชุดเข้าด้วยกัน.
     *
     * @param other ผลอีกชุด
     * @return ผลรวม
     */
    public RuleResult and(RuleResult other) {
        // Step 1: รวม blockers และ warnings โดยไม่ซ้ำ
        List<String> b = new ArrayList<>(blockers);
        other.blockers.stream().filter(x -> !b.contains(x)).forEach(b::add);
        List<String> w = new ArrayList<>(warnings);
        other.warnings.stream().filter(x -> !w.contains(x)).forEach(w::add);
        return of(b, w);
    }
}
