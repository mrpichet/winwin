package car.domain.flow;

/**
 * หนึ่งแท่งในกราฟ Pareto.
 *
 * @param groupId           รหัสกลุ่ม
 * @param name              ชื่อหมวด
 * @param frequency         ความถี่
 * @param weight            น้ำหนัก
 * @param score             Score
 * @param percent           ร้อยละของ Score รวม
 * @param cumulativePercent ร้อยละสะสม
 * @param vitalFew          อยู่ในกลุ่ม "vital few" (สะสมถึง 80% รวมแท่งที่ข้ามเส้น)
 */
public record ParetoPoint(String groupId, String name, int frequency, double weight, double score, double percent,
                          double cumulativePercent, boolean vitalFew) {
}
