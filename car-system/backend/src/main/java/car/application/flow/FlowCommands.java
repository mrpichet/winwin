package car.application.flow;

import car.domain.flow.ConfirmedCause;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowScope;
import car.domain.flow.ProblemGroup;
import car.domain.flow.Technique;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseMethodType;

import java.util.List;
import java.util.Map;

/**
 * คำสั่งของ CAR Flow (หนึ่ง record ต่อหนึ่งขั้น).
 */
public final class FlowCommands {

    private FlowCommands() {
    }

    /**
     * ขั้นที่ 1.
     *
     * @param title     ชื่อ CAR
     * @param scope     ขอบเขต
     * @param technique เทคนิค
     */
    public record Scope(String title, FlowScope scope, Technique technique) {
    }

    /**
     * ขั้นที่ 2.
     *
     * @param problems    ปัญหา
     * @param columnOrder ลำดับคอลัมน์
     */
    public record Problems(List<FlowProblem> problems, List<String> columnOrder) {
    }

    /**
     * ขั้นที่ 3.
     *
     * @param groups กลุ่ม
     */
    public record Groups(List<ProblemGroup> groups) {
    }

    /**
     * ขั้นที่ 4.
     *
     * @param technique เทคนิค
     * @param alpha     ระดับนัยสำคัญ
     * @param weights   น้ำหนักต่อหมวด
     */
    public record Calculation(Technique technique, double alpha, Map<String, Double> weights) {
    }

    /**
     * ขั้นที่ 5.
     *
     * @param groupIds หมวดที่เลือก เรียงตามลำดับ
     * @param reason  เหตุผล (บังคับเมื่อไม่ตามผล)
     */
    public record Selection(List<String> groupIds, String reason) {
        public Selection(String groupId, String reason) {
            this(groupId == null ? List.of() : List.of(groupId), reason);
        }
    }

    /**
     * ขั้นที่ 6 — สร้างอัตโนมัติ.
     *
     * @param method     วิธี
     * @param useLlm     ขอใช้ LLM
     * @param llmConsent ผู้ใช้ยินยอมส่งข้อมูลให้ LLM
     */
    public record GenerateRootCause(RootCauseMethodType method, boolean useLlm, boolean llmConsent) {
    }

    /**
     * ขั้นที่ 6 — บันทึกการแก้ไข.
     *
     * @param analysis ผลที่ผู้ใช้แก้ไข
     */
    public record SaveRootCause(RootCauseAnalysis analysis) {
    }

    /**
     * ขั้นที่ 7.
     *
     * @param causes สาเหตุที่ยืนยัน
     */
    public record Causes(List<ConfirmedCause> causes) {
    }

    /**
     * ขั้นที่ 8.
     *
     * @param actions มาตรการ
     * @param confirm ยืนยันชุดมาตรการ (แสดง Action Proposal Summary)
     */
    public record Actions(List<FlowAction> actions, boolean confirm) {
    }

    /**
     * ขั้นที่ 9.
     *
     * @param result ผลตรวจประสิทธิผล
     */
    public record Effectiveness(EffectivenessResult result) {
    }
}
