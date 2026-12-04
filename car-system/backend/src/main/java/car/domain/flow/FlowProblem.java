package car.domain.flow;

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
                          String description, int frequency, double weight) {

    /** รองรับข้อมูล flow รุ่นก่อนที่ยังไม่มี projectId. */
    public FlowProblem(String id, String name, String category, String projectCode, String description,
                       int frequency, double weight) {
        this(id, name, category, projectCode, projectCode, description, frequency, weight);
    }

    /** ทำความสะอาดข้อมูลนำเข้ารุ่นเก่าที่เก็บ project id ซ้ำใน name/description และใช้ category เป็นชื่อปัญหา. */
    public FlowProblem {
        if (category == null) {
            category = "";
        }
        if (projectId == null || projectId.isBlank()) {
            projectId = projectCode;
        }
        if ((name == null || name.isBlank()) && category != null && !category.isBlank()) {
            name = category;
            category = "";
        } else if (name != null && !name.isBlank() && name.equals(description)
                && category != null && !category.isBlank()) {
            projectId = name;
            name = category;
            category = "";
            description = null;
        }
    }

    /**
     * สร้างจากบันทึกในทะเบียน.
     *
     * @param r บันทึกปัญหา
     * @return แถวในตาราง
     */
    public static FlowProblem of(ProblemRecord r) {
        return new FlowProblem(r.id(), r.name(), r.category(), r.projectCode(), r.description(), r.frequency(), r.weight());
    }
}
