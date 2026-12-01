package com.example.car.application.query;

import com.example.car.application.service.AnalysisMethodService;
import com.example.car.domain.calc.CostSummary;
import com.example.car.domain.calc.ParetoResult;
import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.CostItem;
import com.example.car.domain.model.KpiComparator;
import com.example.car.domain.model.Priority;
import com.example.car.domain.model.Verdict;
import com.example.car.domain.rules.RuleResult;
import com.example.car.domain.rules.TransitionKind;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * Read model (view) ที่ query service คืนให้ชั้น API — แยกจาก domain entity และไม่มี logic.
 */
public final class Views {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (ใช้เป็น namespace).
     */
    private Views() {
    }

    /**
     * เงื่อนไขค้นหารายการ CAR (server-side filter/sort/paging).
     *
     * @param q           คำค้น
     * @param status      สถานะ
     * @param team        ทีม
     * @param priority    ความสำคัญ
     * @param ownerId     เจ้าของ
     * @param overdue     เฉพาะที่มี action เกินกำหนด
     * @param carLevel    ระดับ CAR
     * @param projectCode โครงการ
     * @param focusId     Organizational Focus
     * @param process     กระบวนการ
     * @param sort        การเรียง เช่น -score, carCode, -updatedAt
     * @param page        หน้า (เริ่ม 0)
     * @param size        ขนาดหน้า
     */
    public record CarListQuery(String q, CarStatus status, String team, Priority priority, String ownerId, Boolean overdue,
                               CarLevel carLevel, String projectCode, String focusId, String process, String sort,
                               int page, int size) {
    }

    /**
     * แถวในรายการ CAR.
     *
     * @param id             รหัส
     * @param carCode        CAR Code
     * @param carName        ชื่อ
     * @param carLevel       ระดับ
     * @param projectCode    รหัสโครงการ
     * @param projectName    ชื่อโครงการ
     * @param focusId        Organizational Focus
     * @param focusName      ชื่อ Organizational Focus
     * @param ownerId        เจ้าของ
     * @param ownerName      ชื่อเจ้าของ
     * @param team           ทีม
     * @param process        กระบวนการ
     * @param priority       ความสำคัญ
     * @param priorityScore  คะแนน priority (อาจเป็น null)
     * @param status         สถานะ
     * @param previousStatus สถานะก่อนหน้า
     * @param recurring      เกิดซ้ำ
     * @param openActions    จำนวน action ค้าง
     * @param overdueActions จำนวน action เกินกำหนด
     * @param nextDueDate    วันครบกำหนดถัดไป
     * @param roundNo        รอบวิเคราะห์ปัจจุบัน
     * @param createdAt      เวลาสร้าง
     * @param updatedAt      เวลาแก้ไข
     * @param version        เวอร์ชัน
     */
    public record CarListItem(String id, String carCode, String carName, CarLevel carLevel, String projectCode,
                              String projectName, String focusId, String focusName, String ownerId, String ownerName,
                              String team, String process, Priority priority, Integer priorityScore, CarStatus status,
                              CarStatus previousStatus, boolean recurring, int openActions, int overdueActions,
                              LocalDate nextDueDate, int roundNo, OffsetDateTime createdAt, OffsetDateTime updatedAt,
                              long version) {
    }

    /**
     * ตัวเลือกการย้ายสถานะพร้อม blockers จาก Rules Engine (UI ใช้แสดง checklist โดยไม่เขียนกติกาซ้ำ).
     *
     * @param target             ปลายทาง
     * @param label              ชื่อปุ่ม
     * @param kind               ชนิดการย้าย
     * @param allowed            อนุญาตหรือไม่ (ณ ตอนนี้ ยังไม่รวมเหตุผลที่ผู้ใช้จะกรอก)
     * @param blockers           สิ่งที่ยังขาด
     * @param warnings           คำเตือน
     * @param requiresReason     ต้องกรอกเหตุผล
     * @param requiresReviewDate ต้องกรอกวันที่ทบทวน
     * @param requiresEvidence   ต้องแนบหลักฐาน
     * @param consequence        สิ่งที่จะเกิดขึ้นเมื่อยืนยัน (ภาษาไทย)
     */
    public record TransitionOption(CarStatus target, String label, TransitionKind kind, boolean allowed,
                                   List<String> blockers, List<String> warnings, boolean requiresReason,
                                   boolean requiresReviewDate, boolean requiresEvidence, String consequence) {
    }

    /**
     * ระดับการแจ้งเตือน.
     */
    public enum AlertLevel {
        /** ใกล้ครบกำหนด */
        DUE_SOON,
        /** เกินกำหนด */
        OVERDUE,
        /** CAR พักอยู่ ไม่นับเกินกำหนด */
        PAUSED
    }

    /**
     * การแจ้งเตือน action ใกล้/เกินกำหนด (กติกาข้อ 9).
     *
     * @param carId       รหัส CAR
     * @param carCode     CAR Code
     * @param carName     ชื่อ CAR
     * @param actionId    รหัส action
     * @param actionTitle ชื่อ action
     * @param ownerId     ผู้รับผิดชอบ
     * @param ownerName   ชื่อผู้รับผิดชอบ
     * @param dueDate     วันครบกำหนด
     * @param daysLeft    จำนวนวันที่เหลือ (ติดลบ = เกิน)
     * @param level       ระดับ
     * @param priority    ความสำคัญของ CAR
     * @param message     ข้อความภาษาไทย
     */
    public record ActionAlert(String carId, String carCode, String carName, String actionId, String actionTitle,
                              String ownerId, String ownerName, LocalDate dueDate, long daysLeft, AlertLevel level,
                              Priority priority, String message) {
    }

    /**
     * งานของฉัน.
     *
     * @param carId         รหัส CAR
     * @param carCode       CAR Code
     * @param carName       ชื่อ CAR
     * @param carStatus     สถานะ CAR
     * @param carVersion    เวอร์ชัน CAR
     * @param actionId      รหัส action
     * @param title         ชื่อ action
     * @param status        สถานะ action
     * @param dueDate       วันครบกำหนด
     * @param daysLeft      วันที่เหลือ
     * @param alert         ระดับการแจ้งเตือน (null = ปกติ)
     * @param kpiMetric     ชื่อ KPI
     * @param latestVerdict คำตัดสินล่าสุด
     */
    public record MyActionItem(String carId, String carCode, String carName, CarStatus carStatus, long carVersion,
                               String actionId, String title, ActionStatus status, LocalDate dueDate, long daysLeft,
                               AlertLevel alert, String kpiMetric, Verdict latestVerdict) {
    }

    /**
     * รายการในคิวอนุมัติ.
     *
     * @param type         ชนิด
     * @param carId        รหัส CAR
     * @param carCode      CAR Code
     * @param carName      ชื่อ CAR
     * @param carStatus    สถานะ CAR
     * @param carVersion   เวอร์ชัน CAR
     * @param targetId     รหัสเป้าหมาย
     * @param title        หัวข้อ
     * @param detail       รายละเอียด
     * @param since        เวลาที่เข้าคิว
     * @param requiredRole บทบาทที่ต้องอนุมัติ
     * @param check        ผลตรวจกติกาสำหรับผู้ใช้ปัจจุบัน (blockers/warnings)
     */
    public record ApprovalItem(String type, String carId, String carCode, String carName, CarStatus carStatus,
                               long carVersion, String targetId, String title, String detail, OffsetDateTime since,
                               String requiredRole, RuleResult check) {
    }

    /**
     * ข้อมูลหนึ่งแท่งของกราฟ.
     *
     * @param key   ค่าสำหรับกรอง (เช่น รหัสสถานะ)
     * @param label ป้าย
     * @param value ค่า
     */
    public record Bucket(String key, String label, double value) {
    }

    /**
     * ข้อมูลก่อน–หลังของมาตรการ.
     *
     * @param carId       รหัส CAR
     * @param carCode     CAR Code
     * @param actionTitle มาตรการ
     * @param metricName  ตัวชี้วัด
     * @param baseline    ค่าก่อน
     * @param target      เป้าหมาย
     * @param measured    ค่าหลัง
     * @param comparator  ตัวเปรียบเทียบ
     * @param verdict     คำตัดสิน
     */
    public record BeforeAfter(String carId, String carCode, String actionTitle, String metricName, Double baseline,
                              Double target, Double measured, KpiComparator comparator, Verdict verdict) {
    }

    /**
     * ต้นทุนต่อ CAR สำหรับกราฟ.
     *
     * @param carId      รหัส CAR
     * @param carCode    CAR Code
     * @param copq       ต้นทุนปัญหา
     * @param actionCost ต้นทุนมาตรการ
     */
    public record CostBar(String carId, String carCode, double copq, double actionCost) {
    }

    /**
     * รายการ On Hold.
     *
     * @param carId              รหัส CAR
     * @param carCode            CAR Code
     * @param carName            ชื่อ
     * @param previousStatus     สถานะก่อนพัก
     * @param since              เริ่มพัก
     * @param days               จำนวนวันที่พัก
     * @param reason             เหตุผล
     * @param expectedReviewDate วันที่คาดว่าจะทบทวน
     * @param reviewOverdue      เลยวันที่คาดว่าจะทบทวนแล้ว
     * @param longHold           ค้างนานเกินเกณฑ์
     */
    public record OnHoldItem(String carId, String carCode, String carName, CarStatus previousStatus,
                             OffsetDateTime since, long days, String reason, LocalDate expectedReviewDate,
                             boolean reviewOverdue, boolean longHold) {
    }

    /**
     * การ์ดสรุปของ Dashboard.
     *
     * @param openCars                 CAR ที่เปิดอยู่
     * @param overdueCars              CAR ที่มี action เกินกำหนด
     * @param overdueActions           action เกินกำหนด
     * @param pendingActions           action ค้าง
     * @param longOnHold               On Hold ค้างนาน
     * @param causeEvidencePercent     % สาเหตุที่ยืนยันด้วยหลักฐาน (null ถ้าไม่มีสาเหตุ)
     * @param causeConfirmed           จำนวนสาเหตุที่ยืนยัน
     * @param causeTotal               จำนวนสาเหตุทั้งหมด (ไม่รวมที่ตัดออก)
     * @param effectivenessPassPercent % มาตรการที่ผ่านตรวจประสิทธิผล (null ถ้ายังไม่มีผลตรวจ)
     * @param effectivenessPassed      จำนวนที่ผ่าน
     * @param effectivenessChecked     จำนวนที่ตัดสินแล้ว
     */
    public record DashboardCards(int openCars, int overdueCars, int overdueActions, int pendingActions, int longOnHold,
                                 Double causeEvidencePercent, int causeConfirmed, int causeTotal,
                                 Double effectivenessPassPercent, int effectivenessPassed, int effectivenessChecked) {
    }

    /**
     * Dashboard.
     *
     * @param cards            การ์ดสรุป
     * @param byStatus         ตามสถานะ
     * @param byPriority       ตามความรุนแรง/ความสำคัญ
     * @param byTeam           ตามทีม
     * @param byProcess        ตามกระบวนการ
     * @param recurringProblems ปัญหาที่พบในหลาย CAR
     * @param recurringCauses  หมวดสาเหตุที่พบในหลาย CAR
     * @param beforeAfter      ก่อน–หลังของมาตรการ
     * @param costs            ต้นทุนปัญหา vs ต้นทุนมาตรการ
     * @param onHold           รายการ On Hold
     * @param alerts           การแจ้งเตือน
     */
    public record Dashboard(DashboardCards cards, List<Bucket> byStatus, List<Bucket> byPriority, List<Bucket> byTeam,
                            List<Bucket> byProcess, List<Bucket> recurringProblems, List<Bucket> recurringCauses,
                            List<BeforeAfter> beforeAfter, List<CostBar> costs, List<OnHoldItem> onHold,
                            List<ActionAlert> alerts) {
    }

    /**
     * CAR ที่อาจซ้ำกัน.
     *
     * @param carId      รหัส
     * @param carCode    CAR Code
     * @param carName    ชื่อ
     * @param status     สถานะ
     * @param similarity ความคล้าย 0–1
     */
    public record DuplicateCandidate(String carId, String carCode, String carName, CarStatus status, double similarity) {
    }

    /**
     * บทเรียนจาก CAR ที่ปิดแล้ว.
     *
     * @param carId     รหัส CAR
     * @param carCode   CAR Code
     * @param carName   ชื่อ
     * @param closedAt  วันที่ปิด
     * @param team      ทีม
     * @param process   กระบวนการ
     * @param focusName Organizational Focus
     * @param lessons   บทเรียน
     * @param causes    สาเหตุที่ยืนยัน
     * @param actions   มาตรการที่ผ่าน
     */
    public record LessonItem(String carId, String carCode, String carName, OffsetDateTime closedAt, String team,
                             String process, String focusName, String lessons, List<String> causes,
                             List<String> actions) {
    }

    /**
     * ต้นทุนและความคุ้มค่าต่อ CAR.
     *
     * @param carId   รหัส CAR
     * @param carCode CAR Code
     * @param carName ชื่อ
     * @param status  สถานะ
     * @param summary สรุป
     * @param items   รายการต้นทุน
     * @param formula สูตร
     */
    public record CostView(String carId, String carCode, String carName, CarStatus status, CostSummary summary,
                           List<CostItem> items, String formula) {
    }

    /**
     * บันทึกการอนุมัติหนึ่งครั้ง (สำหรับหน้าหลักฐานของ workflow).
     *
     * @param at       เวลา
     * @param type     ชนิด
     * @param by       ผู้อนุมัติ
     * @param byName   ชื่อผู้อนุมัติ
     * @param round    รอบวิเคราะห์
     * @param decision คำตัดสิน
     * @param detail   รายละเอียด
     * @param warnings คำเตือน ณ เวลานั้น
     */
    public record ApprovalRecord(OffsetDateTime at, String type, String by, String byName, int round, String decision,
                                 String detail, List<String> warnings) {
    }

    /**
     * หลักฐานของ workflow ต่อ CAR (ใช้ประกอบการทบทวนกระบวนการภายใน).
     *
     * @param car         CAR
     * @param approvals   ประวัติการอนุมัติ
     * @param methodsUsed วิธีวิเคราะห์ที่ใช้ (ชื่อ)
     * @param audit       AuditLog
     * @param userNames   แผนที่รหัสผู้ใช้ → ชื่อ
     */
    public record WorkflowEvidence(Car car, List<ApprovalRecord> approvals, List<String> methodsUsed,
                                   List<AuditEntry> audit, Map<String, String> userNames) {
    }

    /**
     * รายละเอียด CAR พร้อมข้อมูลคำนวณ.
     *
     * @param car               CAR
     * @param pareto            Pareto ของรอบปัจจุบัน
     * @param analyses          ผลวิเคราะห์ทุกรอบพร้อมผลคำนวณ (key = เลขรอบ)
     * @param transitions       ตัวเลือกการย้ายสถานะ
     * @param alerts            การแจ้งเตือนของ action
     * @param cost              สรุปต้นทุน
     * @param selectionWarnings คำเตือนการคัดเลือก (ข้อ 14/16)
     * @param draftSummary      ร่างสรุปผลการตัดสินใจ
     * @param causeChecks       ผลตรวจหลักฐานของแต่ละสาเหตุ (key = causeId)
     * @param candidatesEditable แก้ตัวเลือกปัญหาได้หรือไม่ พร้อมเหตุผล
     * @param withinFollowUp    ยังอยู่ในช่วงติดตามหลังปิดหรือไม่
     * @param followUpEnd       วันสิ้นสุดช่วงติดตาม
     */
    public record CarDetailView(Car car, ParetoResult pareto, Map<Integer, List<AnalysisMethodService.AnalysisView>> analyses,
                                List<TransitionOption> transitions, List<ActionAlert> alerts, CostSummary cost,
                                List<String> selectionWarnings, String draftSummary, Map<String, RuleResult> causeChecks,
                                RuleResult candidatesEditable, boolean withinFollowUp, LocalDate followUpEnd) {
    }
}
