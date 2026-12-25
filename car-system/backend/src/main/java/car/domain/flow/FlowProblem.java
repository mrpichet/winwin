package car.domain.flow;

import java.math.BigDecimal;

/**
 * แถวในตารางปัญหาของ CAR Flow (ขั้นที่ 2) — สำเนาจากทะเบียนปัญหาหรือเพิ่มเองในขั้นนี้.
 *
 * @param id          รหัสปัญหา
 * @param name        ชื่อปัญหา (อนุญาตให้เป็นค่าว่างได้เพื่อไม่ให้แถวหายเมื่อล้างข้อความ)
 * @param category    หมวด
 * @param projectCode รหัสโครงการ
 * @param projectId   รหัสโครงการจากทะเบียนต้นทาง (แสดงผลอย่างเดียว)
 * @param description รายละเอียด
 * @param frequency   ความถี่ (≥ 0)
 * @param weight      น้ำหนัก (1–10)
 * @param metricValue     ค่า Metric Value (ไม่บังคับ, ทศนิยมสูงสุด 3 ตำแหน่ง)
 * @param sourceFileName  ชื่อไฟล์ Excel ต้นทาง (null เมื่อเพิ่มเองบนเว็บ)
 * @param sourceSheetName ชื่อแผ่นงาน Excel ต้นทาง (null เมื่อเพิ่มเองบนเว็บ)
 */
public record FlowProblem(String id, String name, String category, String projectCode, String projectId,
                          String description, int frequency, BigDecimal weight, BigDecimal metricValue,
                          String sourceFileName, String sourceSheetName) {

    public FlowProblem(String id, String name, String category, String projectCode, String projectId,
                       String description, int frequency, BigDecimal weight, BigDecimal metricValue) {
        this(id, name, category, projectCode, projectId, description, frequency, weight, metricValue, null, null);
    }

    public FlowProblem(String id, String name, String category, String projectCode, String projectId,
                       String description, int frequency, BigDecimal weight) {
        this(id, name, category, projectCode, projectId, description, frequency, weight, null, null, null);
    }

    public FlowProblem(String id, String name, String category, String projectCode, String projectId,
                       String description, int frequency, double weight) {
        this(id, name, category, projectCode, projectId, description, frequency, BigDecimal.valueOf(weight), null, null, null);
    }

    /** รองรับข้อมูล flow รุ่นก่อนที่ยังไม่มี projectId. */
    public FlowProblem(String id, String name, String category, String projectCode, String description,
                       int frequency, double weight) {
        this(id, name, category, projectCode, projectCode, description, frequency, BigDecimal.valueOf(weight), null, null, null);
    }

    /** Legacy snapshot repairs are applied explicitly during migration, not to current import rows. */
    public FlowProblem {
        if (name == null) {
            name = "";
        }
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
            return new FlowProblem(id, category, "", projectCode, projectId, description, frequency, weight, metricValue, sourceFileName, sourceSheetName);
        } else if (name != null && !name.isBlank() && name.equals(description)
                && category != null && !category.isBlank()) {
            return new FlowProblem(id, category, "", projectCode, name, null, frequency, weight, metricValue, sourceFileName, sourceSheetName);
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
                r.frequency(), BigDecimal.valueOf(r.weight()), null);
    }
}
