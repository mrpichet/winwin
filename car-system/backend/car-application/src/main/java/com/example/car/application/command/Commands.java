package com.example.car.application.command;

import com.example.car.domain.model.AnalysisKind;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.CostType;
import com.example.car.domain.model.KpiCriteria;
import com.example.car.domain.model.Priority;
import com.example.car.domain.model.PriorityScore;
import com.example.car.domain.model.ProblemCollection;
import com.example.car.domain.model.analysis.AnalysisData;

import java.time.LocalDate;
import java.util.List;

/**
 * คำสั่ง (command) ของชั้น Application — เป็นสัญญาเดียวกันที่ REST API ใช้ในวันนี้ และ MCP จะใช้ในอนาคต.
 * ทุกคำสั่งเป็น record แบบ immutable.
 */
public final class Commands {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (ใช้เป็น namespace).
     */
    private Commands() {
    }

    /**
     * สร้าง CAR ใหม่ (สถานะร่าง).
     *
     * @param carLevel          ระดับ CAR
     * @param projectCode       รหัสโครงการ
     * @param carName           ชื่อ CAR
     * @param carOwnerId        เจ้าของ CAR
     * @param team              ทีม
     * @param process           กระบวนการ
     * @param priority          ความสำคัญ
     * @param carCode           CAR Code ที่ต้องการกำหนดเอง (ว่าง = สร้างให้อัตโนมัติ)
     * @param problemCollection Problem Collection Information
     * @param priorityScore     คะแนน priority แบบเสริม
     * @param relatedCarIds     CAR ที่เกี่ยวข้อง
     * @param recurring         เป็นปัญหาเกิดซ้ำหรือไม่
     */
    public record CreateCar(CarLevel carLevel, String projectCode, String carName, String carOwnerId, String team,
                            String process, Priority priority, String carCode, ProblemCollection problemCollection,
                            PriorityScore priorityScore, List<String> relatedCarIds, boolean recurring) {
    }

    /**
     * แก้ไขข้อมูล CAR Information.
     *
     * @param carLevel      ระดับ CAR
     * @param projectCode   รหัสโครงการ
     * @param carName       ชื่อ CAR
     * @param carOwnerId    เจ้าของ CAR
     * @param team          ทีม
     * @param process       กระบวนการ
     * @param priority      ความสำคัญ
     * @param carCode       CAR Code
     * @param priorityScore คะแนน priority แบบเสริม
     * @param relatedCarIds CAR ที่เกี่ยวข้อง
     * @param recurring     เกิดซ้ำหรือไม่
     * @param followUpDays  ช่วงติดตามหลังปิด (วัน)
     */
    public record UpdateCarInfo(CarLevel carLevel, String projectCode, String carName, String carOwnerId,
                                String team, String process, Priority priority, String carCode,
                                PriorityScore priorityScore, List<String> relatedCarIds, boolean recurring,
                                Integer followUpDays) {
    }

    /**
     * หลักฐานที่ส่งเข้ามา.
     *
     * @param title       ชื่อหลักฐาน
     * @param url         ลิงก์ (http/https)
     * @param description คำอธิบาย
     * @param methodId    วิธีวิเคราะห์ที่หลักฐานนี้เป็นผล (อาจว่าง)
     */
    public record EvidenceInput(String title, String url, String description, String methodId) {
    }

    /**
     * ย้ายสถานะ.
     *
     * @param target             สถานะปลายทาง
     * @param reason             เหตุผล
     * @param expectedReviewDate วันที่คาดว่าจะกลับมาทบทวน (On Hold)
     * @param evidence           หลักฐาน (Reopen)
     */
    public record Transition(CarStatus target, String reason, LocalDate expectedReviewDate,
                             List<EvidenceInput> evidence) {
    }

    /**
     * ตัวเลือกปัญหา.
     *
     * @param no          ลำดับ
     * @param category    ชื่อปัญหา
     * @param description รายละเอียด
     * @param frequency   ความถี่
     * @param weight      น้ำหนัก (null = 1)
     * @param source      แหล่งข้อมูล
     */
    public record CandidateInput(Integer no, String category, String description, int frequency, Double weight,
                                 String source) {
    }

    /**
     * บันทึกการคัดเลือกปัญหา.
     *
     * @param selectedCandidateIds ตัวเลือกที่เลือก
     * @param decisionSummary      สรุปผลการตัดสินใจ (ว่าง = ร่างให้อัตโนมัติ)
     * @param rationale            เหตุผล
     */
    public record SelectionInput(List<String> selectedCandidateIds, String decisionSummary, String rationale) {
    }

    /**
     * ตัวชี้วัด.
     *
     * @param name           ชื่อ
     * @param definition     นิยาม
     * @param unit           หน่วย
     * @param baseline       ค่าฐาน
     * @param target         เป้าหมาย
     * @param usl            USL
     * @param lsl            LSL
     * @param ppbRef         อ้างอิง PPB
     * @param adjustmentNote หมายเหตุการปรับค่า
     * @param dataSource     แหล่งข้อมูล
     */
    public record MetricInput(String name, String definition, String unit, Double baseline, Double target,
                              Double usl, Double lsl, String ppbRef, String adjustmentNote, String dataSource) {
    }

    /**
     * เปิดรอบวิเคราะห์ใหม่ด้วยตนเอง (ในสถานะกำลังวิเคราะห์).
     *
     * @param reason           เหตุผล
     * @param reselectProblems ต้องการคัดเลือกปัญหาใหม่หรือไม่ (ปลดล็อกตัวเลือกปัญหาในรอบใหม่)
     */
    public record NewRound(String reason, boolean reselectProblems) {
    }

    /**
     * สาเหตุ.
     *
     * @param description         คำอธิบาย
     * @param category            หมวด
     * @param methodIds           วิธีวิเคราะห์ที่ใช้
     * @param analysisIds         ผลวิเคราะห์ที่สนับสนุน
     * @param confidence          ความมั่นใจ 1–5
     * @param confidenceRationale เหตุผลของความมั่นใจ
     */
    public record CauseInput(String description, String category, List<String> methodIds, List<String> analysisIds,
                             Integer confidence, String confidenceRationale) {
    }

    /**
     * ผลวิเคราะห์.
     *
     * @param kind     ชนิด
     * @param methodId วิธีใน Catalog
     * @param title    ชื่อ
     * @param causeIds สาเหตุที่สนับสนุน
     * @param data     ข้อมูลตามชนิด
     */
    public record AnalysisInput(AnalysisKind kind, String methodId, String title, List<String> causeIds,
                                AnalysisData data) {
    }

    /**
     * มาตรการ.
     *
     * @param causeId     สาเหตุที่ยืนยันแล้ว
     * @param title       ชื่อ
     * @param description รายละเอียด
     * @param ownerId     ผู้รับผิดชอบ
     * @param dueDate     วันครบกำหนด
     * @param kpi         เกณฑ์ KPI
     * @param standardize ทำเป็นมาตรฐานเมื่อผ่าน
     */
    public record ActionInput(String causeId, String title, String description, String ownerId, LocalDate dueDate,
                              KpiCriteria kpi, boolean standardize) {
    }

    /**
     * ผลตรวจประสิทธิผล.
     *
     * @param measuredValue  ค่าที่วัดได้
     * @param sampleSize     ขนาดตัวอย่าง
     * @param dataSource     แหล่งข้อมูล
     * @param sameDefinition ใช้นิยามเดียวกันก่อน–หลัง
     * @param comment        ความเห็น
     * @param evidence       หลักฐาน
     */
    public record EffectivenessInput(double measuredValue, int sampleSize, String dataSource, boolean sameDefinition,
                                     String comment, List<EvidenceInput> evidence) {
    }

    /**
     * ผลติดตามการเกิดซ้ำ.
     *
     * @param checkDate   วันที่ตรวจ
     * @param recurred    เกิดซ้ำหรือไม่
     * @param note        บันทึก
     * @param evidenceUrl ลิงก์หลักฐาน
     */
    public record RecurrenceInput(LocalDate checkDate, boolean recurred, String note, String evidenceUrl) {
    }

    /**
     * รายการต้นทุน.
     *
     * @param type     ประเภท
     * @param label    คำอธิบาย
     * @param quantity ปริมาณ
     * @param unitCost ต้นทุนต่อหน่วย
     * @param actionId มาตรการที่เกี่ยวข้อง
     */
    public record CostItemInput(CostType type, String label, double quantity, double unitCost, String actionId) {
    }

    /**
     * การตัดสินในหน้าอนุมัติ.
     *
     * @param type         ชนิดรายการที่รออนุมัติ
     * @param carId        รหัส CAR
     * @param version      เวอร์ชัน CAR
     * @param targetId     รหัสเป้าหมาย (สาเหตุ/ผลตรวจ) ถ้ามี
     * @param decision     APPROVE, RETURN, PASS หรือ FAIL
     * @param comment      ความเห็น/เหตุผล
     * @param approvedDate วันที่อนุมัติ (สำหรับการคัดเลือกปัญหา)
     * @param evidence     หลักฐาน (สำหรับ Reopen)
     */
    public record Decide(ApprovalType type, String carId, long version, String targetId, Decision decision,
                         String comment, LocalDate approvedDate, List<EvidenceInput> evidence) {
    }

    /**
     * ชนิดรายการในคิวอนุมัติ.
     */
    public enum ApprovalType {
        /** อนุมัติการคัดเลือกปัญหา */
        PROBLEM_SELECTION,
        /** ยืนยันสาเหตุ */
        CAUSE_CONFIRMATION,
        /** อนุมัติมาตรการ */
        ACTION_PLAN,
        /** ผลตรวจประสิทธิผล */
        EFFECTIVENESS,
        /** พิจารณาไม่รับดำเนินการ */
        REJECT,
        /** พิจารณาเปิดใหม่ */
        REOPEN
    }

    /**
     * คำตัดสิน.
     */
    public enum Decision {
        /** อนุมัติ */
        APPROVE,
        /** ส่งกลับพร้อมความเห็น */
        RETURN,
        /** ผ่าน (ผลตรวจประสิทธิผล) */
        PASS,
        /** ไม่ผ่าน (ผลตรวจประสิทธิผล) */
        FAIL
    }
}
