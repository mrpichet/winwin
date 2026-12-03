package car.domain.flow;

import java.time.LocalDate;

/**
 * บันทึกปัญหาในทะเบียนปัญหา (แหล่งข้อมูลของขั้นที่ 2).
 *
 * @param id          รหัส
 * @param name        ชื่อปัญหา
 * @param category    หมวดที่ผู้บันทึกระบุ (อาจว่าง)
 * @param projectCode รหัสโครงการ
 * @param description รายละเอียด
 * @param frequency   จำนวนครั้งที่พบ
 * @param weight      น้ำหนักเริ่มต้น (1–10)
 * @param occurredOn  วันที่พบล่าสุด
 */
public record ProblemRecord(String id, String name, String category, String projectCode, String description,
                            int frequency, double weight, LocalDate occurredOn) {
}
