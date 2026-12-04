package car.domain.flow;

import java.util.ArrayList;
import java.util.List;

/**
 * การเลือกหมวดปัญหาที่จะแก้ (ขั้นที่ 5).
 *
 * @param groupId            หมวดแรกที่เลือก (รองรับ client รุ่นเก่า)
 * @param groupIds           หมวดที่เลือก เรียงตามลำดับที่ต้องการดำเนินการ
 * @param recommendedGroupId หมวดที่ระบบแนะนำ ณ เวลาที่เลือก
 * @param followsResult      เลือกตามผลวิเคราะห์หรือไม่
 * @param reason             เหตุผล (บังคับเมื่อไม่เลือกตามผล)
 */
public record FlowSelection(String groupId, List<String> groupIds, String recommendedGroupId, boolean followsResult,
                            String reason) {

    /** สร้างการเลือกแบบเดิมหนึ่งหมวด. */
    public FlowSelection(String groupId, String recommendedGroupId, boolean followsResult, String reason) {
        this(groupId, groupId == null ? List.of() : List.of(groupId), recommendedGroupId, followsResult, reason);
    }

    /** สร้างการเลือกหลายหมวดตามลำดับ. */
    public FlowSelection(List<String> groupIds, String recommendedGroupId, boolean followsResult, String reason) {
        this(groupIds == null || groupIds.isEmpty() ? null : groupIds.getFirst(), groupIds, recommendedGroupId,
                followsResult, reason);
    }

    public FlowSelection {
        List<String> normalized = new ArrayList<>();
        if (groupIds != null) {
            for (String id : groupIds) {
                if (id != null && !id.isBlank() && !normalized.contains(id)) normalized.add(id);
            }
        }
        if (normalized.isEmpty() && groupId != null && !groupId.isBlank()) normalized.add(groupId);
        groupIds = List.copyOf(normalized);
        groupId = groupIds.isEmpty() ? null : groupIds.getFirst();
    }
}
