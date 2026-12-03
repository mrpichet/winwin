package car.domain.flow;

/**
 * คะแนนของหมวด: Score = frequency × weight.
 *
 * @param groupId   รหัสกลุ่ม
 * @param name      ชื่อหมวด
 * @param frequency ความถี่รวมของสมาชิก
 * @param weight    น้ำหนักที่ผู้ใช้กำหนด
 * @param score     frequency × weight
 */
public record CategoryScore(String groupId, String name, int frequency, double weight, double score) {
}
