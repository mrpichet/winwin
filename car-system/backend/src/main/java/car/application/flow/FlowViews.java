package car.application.flow;

import car.domain.flow.CarFlow;
import car.domain.flow.CauseKind;
import car.domain.flow.FlowAnalysis;
import car.domain.model.CarLevel;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * มุมมองอ่านอย่างเดียวของ CAR Flow.
 */
public final class FlowViews {

    private FlowViews() {
    }

    /**
     * รายละเอียด CAR Flow.
     *
     * @param flow     ข้อมูล
     * @param analysis ผลขั้นที่ 4 (null ถ้ายังไม่จัดกลุ่ม)
     * @param proposal Action Proposal Summary (null ถ้ายังไม่มีมาตรการ)
     * @param canEdit  ผู้ใช้ปัจจุบันแก้ไขได้หรือไม่
     * @param llmAvailable เปิดใช้ LLM ในระบบหรือไม่
     */
    public record FlowDetail(CarFlow flow, FlowAnalysis analysis, ActionProposal proposal, boolean canEdit,
                             boolean llmAvailable) {
    }

    /**
     * แถวในรายการ CAR Flow.
     *
     * @param id            รหัส
     * @param code          รหัสที่แสดง
     * @param title         ชื่อ
     * @param level         ระดับ
     * @param scopeLabel    คำอธิบายขอบเขต
     * @param completedStep ขั้นที่ผ่านแล้ว
     * @param updatedAt     แก้ไขล่าสุด
     */
    public record FlowListItem(String id, String code, String title, CarLevel level, String scopeLabel, int completedStep,
                               OffsetDateTime updatedAt, long version, boolean canEdit) {
    }

    /**
     * สรุปข้อเสนอมาตรการ (แสดงเมื่อยืนยันขั้นที่ 8).
     *
     * @param problemName หมวดปัญหาที่แก้
     * @param frequency   ความถี่ของหมวด
     * @param score       Score ของหมวด
     * @param causes      สาเหตุที่ยืนยัน
     * @param actions     มาตรการ
     * @param lastDueDate กำหนดเสร็จช้าที่สุด
     */
    public record ActionProposal(String problemName, int frequency, double score, List<ProposalCause> causes,
                                 List<ProposalAction> actions, LocalDate lastDueDate) {
    }

    /**
     * สาเหตุในข้อเสนอ.
     *
     * @param id   รหัส
     * @param text ข้อความ
     * @param kind ประเภท
     */
    public record ProposalCause(String id, String text, CauseKind kind) {
    }

    /**
     * มาตรการในข้อเสนอ.
     *
     * @param id        รหัส
     * @param title     ชื่อ
     * @param details   รายละเอียด
     * @param ownerName ชื่อผู้รับผิดชอบ
     * @param dueDate   กำหนดเสร็จ
     * @param causes    ข้อความสาเหตุที่แก้
     */
    public record ProposalAction(String id, String title, String details, String ownerName, LocalDate dueDate,
                                 List<String> causes) {
    }
}
