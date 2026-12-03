package car.domain.flow;

/**
 * การเลือกหมวดปัญหาที่จะแก้ (ขั้นที่ 5).
 *
 * @param groupId            หมวดที่เลือก
 * @param recommendedGroupId หมวดที่ระบบแนะนำ ณ เวลาที่เลือก
 * @param followsResult      เลือกตามผลวิเคราะห์หรือไม่
 * @param reason             เหตุผล (บังคับเมื่อไม่เลือกตามผล)
 */
public record FlowSelection(String groupId, String recommendedGroupId, boolean followsResult, String reason) {
}
