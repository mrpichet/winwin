package car.domain.flow;

import java.util.List;

/**
 * กลุ่มปัญหา = หมวด (Category) ที่ผู้ใช้ตั้งชื่อ (ขั้นที่ 3). ความถี่ของหมวดระบบคำนวณจากสมาชิก.
 *
 * @param id         รหัสกลุ่ม
 * @param name       ชื่อหมวด
 * @param problemIds รหัสปัญหาที่อยู่ในกลุ่ม
 * @param origin     ที่มา
 */
public record ProblemGroup(String id, String name, List<String> problemIds, GroupOrigin origin) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public ProblemGroup {
        problemIds = problemIds == null ? List.of() : List.copyOf(problemIds);
    }
}
