package car.domain.flow;

import java.math.BigDecimal;

/**
 * แถวในตารางปัญหาของ CAR Flow (ขั้นที่ 2) — สำเนาจากทะเบียนปัญหาหรือเพิ่มเองในขั้นนี้.
 *
 * @param id          รหัสปัญหา
 * @param name        ชื่อปัญหา
 * @param category    หมวด
 * @param projectCode รหัสโครงการ
 * @param projectId   รหัสโครงการจากทะเบียนต้นทาง (แสดงผลอย่างเดียว)
 * @param description รายละเอียด
 * @param frequency   ความถี่ (≥ 0)
 * @param weight      น้ำหนัก (1–10)
 */
public record FlowProblem(String id, String name, String category, String projectCode, String projectId,
                          String description, int frequency, BigDecimal weight) {

    public FlowProblem(String id, String name, String category, String projectCode, String projectId,
                       String description, int frequency, double weight) {
        this(id, name, category, projectCode, projectId, description, frequency, BigDecimal.valueOf(weight));
    }

    /** รองรับข้อมูล flow รุ่นก่อนที่ยังไม่มี projectId. */
    public FlowProblem(String id, String name, String category, String projectCode, String description,
                       int frequency, double weight) {
        this(id, name, category, projectCode, projectCode, description, frequency, BigDecimal.valueOf(weight));
    }

    /** Legacy snapshot repairs are applied explicitly during migration, not to current import rows. */
    public FlowProblem {
        if (category == null) {
            category = "";
        }
        if (projectId == null || projectId.isBlank()) {
            projectId = projectCode;
        }
    }

    /** Repairs the legacy field layout when importing pre-relational snapshots. */
    public FlowProblem normalizeLegacyFields() {
        if ((name == null || name.isBlank()) && category != null && !category.isBlank()) {
            return new FlowProblem(id, category, "", projectCode, projectId, description, frequency, weight);
        } else if (name != null && !name.isBlank() && name.equals(description)
                && category != null && !category.isBlank()) {
            return new FlowProblem(id, category, "", projectCode, name, null, frequency, weight);
        }
        return this;
    }

    /**
     * สร้างจากบันทึกในทะเบียน.
     *
     * @param r บันทึกปัญหา
     * @return แถวในตาราง
     */
    public static FlowProblem of(ProblemRecord r) {
        return new FlowProblem(r.id(), r.name(), r.category(), r.projectCode(), r.projectCode(), r.description(),
                r.frequency(), BigDecimal.valueOf(r.weight()));
    }
}
