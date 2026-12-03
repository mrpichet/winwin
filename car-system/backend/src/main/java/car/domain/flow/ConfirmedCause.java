package car.domain.flow;

/**
 * สาเหตุที่ยืนยันแล้ว.
 *
 * @param id               รหัส
 * @param text             ข้อความสาเหตุ
 * @param kind             ประเภท
 * @param rootCauseItemId  รายการในขั้นที่ 6 ที่เป็นที่มา (null ถ้าเพิ่มเอง)
 */
public record ConfirmedCause(String id, String text, CauseKind kind, String rootCauseItemId) {
}
