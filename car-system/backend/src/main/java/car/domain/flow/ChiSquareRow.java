package car.domain.flow;

/**
 * หนึ่งหมวดในตาราง chi-square goodness-of-fit.
 *
 * @param groupId     รหัสกลุ่ม
 * @param name        ชื่อหมวด
 * @param observed    ความถี่ที่สังเกตได้
 * @param expected    ความถี่คาดหวัง = total / k
 * @param residual    standardized residual = (O − E) / √E
 * @param significant |residual| เกินค่าวิกฤตของ alpha (เช่น 1.96 ที่ alpha 0.05)
 */
public record ChiSquareRow(String groupId, String name, int observed, double expected, double residual,
                           boolean significant) {
}
