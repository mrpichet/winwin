package car.domain.flow.rootcause;

import java.time.OffsetDateTime;

/**
 * สถานะของขั้นที่ 6: ค่าที่ระบบสร้าง (เก็บแยก) และค่าปัจจุบันที่ผู้ใช้แก้ไข.
 *
 * @param system      ผลที่ระบบสร้างล่าสุด (ไม่ถูกแก้ไข — ใช้ Reset)
 * @param current     ผลปัจจุบัน (รวมการแก้ไขของผู้ใช้)
 * @param generator   ตัวสร้างที่ใช้จริง (SYSTEM_RULE หรือ SYSTEM_LLM)
 * @param note        หมายเหตุ (เช่น "LLM ไม่ตอบ จึงใช้ระบบกฎแทน")
 * @param generatedAt เวลาที่สร้าง
 */
public record RootCauseState(RootCauseAnalysis system, RootCauseAnalysis current, ItemSource generator, String note,
                             OffsetDateTime generatedAt) {
}
