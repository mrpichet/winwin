package com.example.car.api.dto;

import com.example.car.application.query.Views;
import com.example.car.application.service.AnalysisMethodService;
import com.example.car.domain.calc.CostSummary;
import com.example.car.domain.calc.ParetoResult;
import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.CauseStatus;
import com.example.car.domain.model.CostItem;
import com.example.car.domain.model.EffectivenessCheck;
import com.example.car.domain.model.Evidence;
import com.example.car.domain.model.HoldInfo;
import com.example.car.domain.model.KpiCriteria;
import com.example.car.domain.model.Metric;
import com.example.car.domain.model.MetricTemplate;
import com.example.car.domain.model.OdcOptions;
import com.example.car.domain.model.OrganizationalFocus;
import com.example.car.domain.model.Priority;
import com.example.car.domain.model.PriorityScore;
import com.example.car.domain.model.ProblemCandidate;
import com.example.car.domain.model.ProblemCollection;
import com.example.car.domain.model.ProblemSelection;
import com.example.car.domain.model.Project;
import com.example.car.domain.model.RecurrenceCheck;
import com.example.car.domain.model.ReopenRecord;
import com.example.car.domain.model.ScoreLevel;
import com.example.car.domain.model.StatusChange;
import com.example.car.domain.model.User;
import com.example.car.domain.model.YearFormat;
import com.example.car.domain.model.analysis.AnalysisArtifact;
import com.example.car.domain.rules.RuleResult;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * DTO ของคำตอบ (response body).
 * <p>แยกจาก entity ของ domain ที่เป็น mutable เพื่อให้สัญญา API คงที่แม้ภายในเปลี่ยน.</p>
 */
public final class Responses {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (ใช้เป็น namespace).
     */
    private Responses() {
    }

    /**
     * CAR ฉบับเต็ม.
     *
     * @param id                 id ภายใน
     * @param carCode            รหัส CAR
     * @param carName            ชื่อ
     * @param carLevel           ระดับ
     * @param projectCode        รหัสโครงการ
     * @param projectName        ชื่อโครงการ
     * @param carOwnerId         ผู้รับผิดชอบ
     * @param reporterId         ผู้แจ้ง
     * @param team               ทีม
     * @param process            กระบวนการ
     * @param priority           ความสำคัญ
     * @param priorityScore      คะแนนความสำคัญ
     * @param status             สถานะ
     * @param previousStatus     สถานะก่อนพัก
     * @param hold               ข้อมูลการพัก
     * @param recurring          ปัญหาซ้ำ
     * @param relatedCarIds      CAR ที่เกี่ยวข้อง
     * @param createdAt          เวลาสร้าง
     * @param updatedAt          เวลาแก้ไขล่าสุด
     * @param submittedAt        เวลาส่ง
     * @param closedAt           เวลาปิด
     * @param followUpDays       ระยะติดตามหลังปิด
     * @param rejectReason       เหตุผลการปฏิเสธ
     * @param version            เวอร์ชัน (ส่งกลับมาทุกครั้งที่แก้ไข)
     * @param problemCollection  ข้อมูลปัญหา
     * @param metrics            ตัวชี้วัด
     * @param evidence           หลักฐาน
     * @param currentRound       หมายเลขรอบปัจจุบัน
     * @param rounds             รอบวิเคราะห์ทั้งหมด
     * @param recurrenceChecks   ผลตรวจการเกิดซ้ำ
     * @param statusHistory      ประวัติสถานะ
     * @param reopenHistory      ประวัติการเปิดใหม่
     * @param lessonsLearned     บทเรียน
     * @param costItems          รายการต้นทุน
     */
    public record CarDto(String id, String carCode, String carName, CarLevel carLevel, String projectCode,
                         String projectName, String carOwnerId, String reporterId, String team, String process,
                         Priority priority, PriorityScore priorityScore, CarStatus status, CarStatus previousStatus,
                         HoldInfo hold, boolean recurring, List<String> relatedCarIds, OffsetDateTime createdAt,
                         OffsetDateTime updatedAt, OffsetDateTime submittedAt, OffsetDateTime closedAt,
                         int followUpDays, String rejectReason, long version, ProblemCollection problemCollection,
                         List<Metric> metrics, List<Evidence> evidence, int currentRound, List<RoundDto> rounds,
                         List<RecurrenceCheck> recurrenceChecks, List<StatusChange> statusHistory,
                         List<ReopenRecord> reopenHistory, String lessonsLearned, List<CostItem> costItems) {
    }

    /**
     * รอบวิเคราะห์.
     *
     * @param number            หมายเลขรอบ
     * @param openedAt          เวลาเปิด
     * @param openReason        เหตุผลที่เปิด
     * @param problemCandidates ปัญหาที่เสนอ
     * @param selectionHistory  ประวัติการคัดเลือก (ล่าสุดอยู่ท้าย)
     * @param causes            สาเหตุ
     * @param analyses          ผลวิเคราะห์
     * @param actions           มาตรการ
     * @param closed            ปิดรอบแล้วหรือไม่
     * @param closeReason       เหตุผลที่ปิดรอบ
     */
    public record RoundDto(int number, OffsetDateTime openedAt, String openReason,
                           List<ProblemCandidate> problemCandidates, List<ProblemSelection> selectionHistory,
                           List<CauseDto> causes, List<AnalysisArtifact> analyses, List<ActionDto> actions,
                           boolean closed, String closeReason) {
    }

    /**
     * สาเหตุ.
     *
     * @param id                  id
     * @param description         คำอธิบาย
     * @param category            หมวด
     * @param analystId           ผู้วิเคราะห์
     * @param methodIds           วิธีวิเคราะห์ที่ใช้
     * @param evidence            หลักฐาน
     * @param analysisIds         ผลวิเคราะห์ที่อ้างอิง
     * @param confidence          ความมั่นใจ
     * @param confidenceRationale เหตุผลของความมั่นใจ
     * @param status              สถานะ
     * @param requestedAt         เวลาขอยืนยัน
     * @param confirmedBy         ผู้ยืนยัน
     * @param confirmedAt         เวลายืนยัน
     * @param reviewComment       ความเห็นผู้ทบทวน
     * @param approvalWarnings    คำเตือนตอนยืนยัน
     */
    public record CauseDto(String id, String description, String category, String analystId, List<String> methodIds,
                           List<Evidence> evidence, List<String> analysisIds, Integer confidence,
                           String confidenceRationale, CauseStatus status, OffsetDateTime requestedAt,
                           String confirmedBy, OffsetDateTime confirmedAt, String reviewComment,
                           List<String> approvalWarnings) {
    }

    /**
     * มาตรการแก้ไข.
     *
     * @param id          id
     * @param causeId     สาเหตุ
     * @param title       ชื่อ
     * @param description รายละเอียด
     * @param ownerId     ผู้รับผิดชอบ
     * @param dueDate     กำหนดเสร็จ
     * @param status      สถานะ
     * @param kpi         เกณฑ์วัดผล
     * @param standardize ทำเป็นมาตรฐาน
     * @param createdAt   เวลาสร้าง
     * @param approvedBy  ผู้อนุมัติแผน
     * @param approvedAt  เวลาอนุมัติ
     * @param startedAt   เวลาเริ่ม
     * @param completedAt เวลาเสร็จ
     * @param checks      ผลวัดประสิทธิผล
     */
    public record ActionDto(String id, String causeId, String title, String description, String ownerId,
                            LocalDate dueDate, ActionStatus status, KpiCriteria kpi, boolean standardize,
                            OffsetDateTime createdAt, String approvedBy, OffsetDateTime approvedAt,
                            OffsetDateTime startedAt, OffsetDateTime completedAt, List<EffectivenessCheck> checks) {
    }

    /**
     * รายละเอียด CAR พร้อมค่าคำนวณและตัวเลือกการเปลี่ยนสถานะ — คำตอบของทุกคำขอแก้ไข CAR.
     *
     * @param car                CAR
     * @param pareto             ผล Pareto ของรอบปัจจุบัน
     * @param analyses           ผลวิเคราะห์ที่คำนวณแล้ว แยกตามรอบ
     * @param transitions        ตัวเลือกการเปลี่ยนสถานะพร้อม blockers
     * @param alerts             การแจ้งเตือนของมาตรการ
     * @param cost               สรุปต้นทุน
     * @param selectionWarnings  คำเตือนการคัดเลือกปัญหา
     * @param draftSummary       ร่างสรุปการตัดสินใจ
     * @param causeChecks        ผลตรวจหลักฐานของแต่ละสาเหตุ
     * @param candidatesEditable แก้ไขรายการปัญหาได้หรือไม่ (พร้อมเหตุผล)
     * @param withinFollowUp     อยู่ในช่วงติดตามหลังปิดหรือไม่
     * @param followUpEnd        วันสิ้นสุดช่วงติดตาม
     * @param warnings           คำเตือนจากการแก้ไขครั้งนี้ (ถ้ามี)
     */
    public record CarDetailResponse(CarDto car, ParetoResult pareto,
                                    Map<Integer, List<AnalysisMethodService.AnalysisView>> analyses,
                                    List<Views.TransitionOption> transitions, List<Views.ActionAlert> alerts,
                                    CostSummary cost, List<String> selectionWarnings, String draftSummary,
                                    Map<String, RuleResult> causeChecks, RuleResult candidatesEditable,
                                    boolean withinFollowUp, LocalDate followUpEnd, List<String> warnings) {
    }

    /**
     * หลักฐานการทำงานตาม workflow ของ CAR.
     *
     * @param car         CAR
     * @param approvals   บันทึกการอนุมัติ
     * @param methodsUsed วิธีวิเคราะห์ที่ใช้
     * @param audit       audit log
     * @param userNames   แผนที่ id → ชื่อผู้ใช้
     */
    public record WorkflowEvidenceResponse(CarDto car, List<Views.ApprovalRecord> approvals,
                                           List<String> methodsUsed, List<AuditEntry> audit,
                                           Map<String, String> userNames) {
    }

    /**
     * การตั้งค่าทั้งหมด.
     *
     * @param version              เวอร์ชัน
     * @param users                ผู้ใช้
     * @param teams                ทีม
     * @param processes            กระบวนการ
     * @param scoreLevels          ระดับคะแนน
     * @param metricTemplates      แม่แบบตัวชี้วัด
     * @param analysisMethods      แคตตาล็อกวิธีวิเคราะห์
     * @param odcOptions           ตัวเลือก ODC
     * @param projects             โครงการ
     * @param organizationalFocus  Organizational Focus
     * @param dataTypes            ชนิดข้อมูล
     * @param alertDaysDefault     วันแจ้งเตือนเริ่มต้น
     * @param alertDaysByPriority  วันแจ้งเตือนตามความสำคัญ
     * @param followUpDaysDefault  ระยะติดตามเริ่มต้น
     * @param longHoldDays         เกณฑ์พักนาน
     * @param yearFormat           รูปแบบปี
     * @param carCodePattern       รูปแบบรหัส
     * @param fmeaHighSeverity     severity สูง
     * @param fmeaRpnThreshold     เกณฑ์ RPN
     * @param minSampleSizeWarning ขนาดตัวอย่างขั้นต่ำ
     */
    public record SettingsDto(long version, List<User> users, List<String> teams, List<String> processes,
                              List<ScoreLevel> scoreLevels, List<MetricTemplate> metricTemplates,
                              List<AnalysisMethod> analysisMethods, OdcOptions odcOptions, List<Project> projects,
                              List<OrganizationalFocus> organizationalFocus, List<String> dataTypes,
                              int alertDaysDefault, Map<Priority, Integer> alertDaysByPriority,
                              int followUpDaysDefault, int longHoldDays, YearFormat yearFormat,
                              String carCodePattern, int fmeaHighSeverity, int fmeaRpnThreshold,
                              int minSampleSizeWarning) {
    }

    /**
     * สถานะ session ปัจจุบัน.
     *
     * @param actor      ผู้กระทำที่เลือก (null ถ้ายังไม่เลือก)
     * @param users      ผู้ใช้ที่เลือกได้
     * @param yearFormat รูปแบบปีที่ตั้งค่า
     * @param timezone   โซนเวลาของระบบ
     * @param serverTime เวลาปัจจุบันของ server
     */
    public record SessionResponse(User actor, List<User> users, YearFormat yearFormat, String timezone,
                                  OffsetDateTime serverTime) {
    }

    /**
     * ผลการรีเซ็ตข้อมูล.
     *
     * @param backup  ชื่อไฟล์สำรองที่สร้างก่อนรีเซ็ต
     * @param message ข้อความ
     */
    public record ResetResponse(String backup, String message) {
    }
}
