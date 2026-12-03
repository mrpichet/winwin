package car.domain.flow.rootcause;

/**
 * สาเหตุที่เคยยืนยันแล้วใน CAR ก่อนหน้า (ใช้โดย RuleBasedRootCauseGenerator).
 *
 * @param text     ข้อความสาเหตุ
 * @param category หมวดปัญหาของ CAR นั้น
 * @param count    จำนวน CAR ที่ยืนยันสาเหตุนี้
 */
public record PastCause(String text, String category, int count) {
}
