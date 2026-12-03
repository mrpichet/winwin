package car.domain.flow;

/**
 * แถวในตารางปัญหาของ CAR Flow (ขั้นที่ 2) — สำเนาจากทะเบียนปัญหาหรือเพิ่มเองในขั้นนี้.
 *
 * @param id          รหัสปัญหา
 * @param name        ชื่อปัญหา
 * @param category    หมวด
 * @param projectCode รหัสโครงการ
 * @param description รายละเอียด
 * @param frequency   ความถี่ (≥ 0)
 * @param weight      น้ำหนัก (1–10)
 */
public record FlowProblem(String id, String name, String category, String projectCode, String description,
                          int frequency, double weight) {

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
