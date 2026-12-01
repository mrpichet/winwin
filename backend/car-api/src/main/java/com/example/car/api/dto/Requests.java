package com.example.car.api.dto;

import com.example.car.application.command.Commands;
import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisKind;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.KpiCriteria;
import com.example.car.domain.model.MetricTemplate;
import com.example.car.domain.model.OdcOptions;
import com.example.car.domain.model.OrganizationalFocus;
import com.example.car.domain.model.Priority;
import com.example.car.domain.model.PriorityScore;
import com.example.car.domain.model.Project;
import com.example.car.domain.model.ScoreLevel;
import com.example.car.domain.model.User;
import com.example.car.domain.model.Verdict;
import com.example.car.domain.model.YearFormat;
import com.example.car.domain.model.analysis.AnalysisData;
import com.example.car.domain.model.analysis.FmeaItem;
import com.example.car.domain.model.analysis.ParetoInput;
import com.example.car.domain.model.analysis.StatisticsData;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * DTO ของคำขอ (request body) ทั้งหมด.
 * <p>Bean Validation ตรวจเฉพาะรูปแบบพื้นฐาน (ต้องมี/ความยาว) — กฎธุรกิจทั้งหมดตรวจที่ชั้น domain/application.
 * คำขอที่แก้ไข CAR ที่มีอยู่ต้องส่ง {@code version} ล่าสุดเสมอ (optimistic concurrency).</p>
 */
public final class Requests {

    /** ข้อความเมื่อไม่ได้ส่งเวอร์ชัน. */
    private static final String VERSION_REQUIRED = "ต้องระบุ version ของข้อมูลล่าสุด";

    /**
     * ป้องกันการสร้างอินสแตนซ์ (ใช้เป็น namespace).
     */
    private Requests() {
    }

    /**
     * หลักฐานแนบ.
     *
     * @param title       ชื่อหลักฐาน
     * @param url         ลิงก์ http/https
     * @param description คำอธิบาย
     * @param methodId    วิธีวิเคราะห์ที่เกี่ยวข้อง
     */
    public record EvidenceBody(@Size(max = 200) String title, @Size(max = 2048) String url,
                               @Size(max = 4000) String description, String methodId) {

        /**
         * แปลงเป็นคำสั่งของชั้น application.
         *
         * @return EvidenceInput
         */
        public Commands.EvidenceInput toCommand() {
            // Step 1: คัดลอกค่าตรง ๆ
            return new Commands.EvidenceInput(title, url, description, methodId);
        }

        /**
         * แปลงรายการหลักฐาน (null → ว่าง).
         *
         * @param list รายการ
         * @return รายการคำสั่ง
         */
        public static List<Commands.EvidenceInput> toCommands(List<EvidenceBody> list) {
            // Step 1: รองรับค่า null
            return list == null ? List.of() : list.stream().map(EvidenceBody::toCommand).toList();
        }
    }

    /**
     * สร้าง CAR.
     *
     * @param carLevel          ระดับ CAR
     * @param projectCode       รหัสโครงการ (จำเป็นเมื่อระดับ PROJECT)
     * @param carName           ชื่อ CAR
     * @param carOwnerId        ผู้รับผิดชอบ
     * @param team              ทีม
     * @param process           กระบวนการ
     * @param priority          ความสำคัญ
     * @param carCode           รหัสกำหนดเอง (ว่าง = สร้างอัตโนมัติ)
     * @param problemCollection ข้อมูลปัญหา
     * @param priorityScore     คะแนนความสำคัญ
     * @param relatedCarIds     CAR ที่เกี่ยวข้อง
     * @param recurring         ปัญหาซ้ำหรือไม่
     */
    public record CreateCarBody(CarLevel carLevel, String projectCode, @NotBlank @Size(max = 200) String carName,
                                String carOwnerId, String team, String process, Priority priority, String carCode,
                                com.example.car.domain.model.ProblemCollection problemCollection,
                                PriorityScore priorityScore, List<String> relatedCarIds, boolean recurring) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return CreateCar
         */
        public Commands.CreateCar toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.CreateCar(carLevel, projectCode, carName, carOwnerId, team, process, priority, carCode,
                    problemCollection, priorityScore, relatedCarIds, recurring);
        }
    }

    /**
     * แก้ไขข้อมูลทั่วไปของ CAR.
     *
     * @param version       เวอร์ชันล่าสุด
     * @param carLevel      ระดับ CAR
     * @param projectCode   รหัสโครงการ
     * @param carName       ชื่อ
     * @param carOwnerId    ผู้รับผิดชอบ
     * @param team          ทีม
     * @param process       กระบวนการ
     * @param priority      ความสำคัญ
     * @param carCode       รหัส CAR
     * @param priorityScore คะแนนความสำคัญ
     * @param relatedCarIds CAR ที่เกี่ยวข้อง
     * @param recurring     ปัญหาซ้ำ
     * @param followUpDays  ระยะติดตามหลังปิด (วัน)
     */
    public record UpdateCarBody(@NotNull(message = VERSION_REQUIRED) Long version, CarLevel carLevel,
                                String projectCode, @NotBlank @Size(max = 200) String carName, String carOwnerId,
                                String team, String process, Priority priority, String carCode,
                                PriorityScore priorityScore, List<String> relatedCarIds, boolean recurring,
                                Integer followUpDays) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return UpdateCarInfo
         */
        public Commands.UpdateCarInfo toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.UpdateCarInfo(carLevel, projectCode, carName, carOwnerId, team, process, priority,
                    carCode, priorityScore, relatedCarIds, recurring, followUpDays);
        }
    }

    /**
     * ข้อมูลการรวบรวมปัญหา (Problem Collection).
     *
     * @param version           เวอร์ชันล่าสุด
     * @param problemCollection ข้อมูล
     */
    public record ProblemCollectionBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                        @NotNull com.example.car.domain.model.ProblemCollection problemCollection) {
    }

    /**
     * เปลี่ยนสถานะ.
     *
     * @param version            เวอร์ชันล่าสุด
     * @param target             สถานะเป้าหมาย
     * @param reason             เหตุผล
     * @param expectedReviewDate วันที่คาดว่าจะทบทวน (พักงาน)
     * @param evidence           หลักฐาน (เปิดใหม่)
     */
    public record TransitionBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                 @NotNull(message = "ต้องระบุสถานะเป้าหมาย") CarStatus target,
                                 @Size(max = 4000) String reason, LocalDate expectedReviewDate,
                                 List<@Valid EvidenceBody> evidence) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return Transition
         */
        public Commands.Transition toCommand() {
            // Step 1: คัดลอกค่าและแปลงหลักฐาน
            return new Commands.Transition(target, reason, expectedReviewDate, EvidenceBody.toCommands(evidence));
        }
    }

    /**
     * เปิดรอบวิเคราะห์ใหม่.
     *
     * @param version          เวอร์ชันล่าสุด
     * @param reason           เหตุผล
     * @param reselectProblems คัดเลือกปัญหาใหม่หรือไม่
     */
    public record NewRoundBody(@NotNull(message = VERSION_REQUIRED) Long version,
                               @NotBlank(message = "ต้องระบุเหตุผล") @Size(max = 4000) String reason,
                               boolean reselectProblems) {
    }

    /**
     * เพิ่มหลักฐานให้ CAR หรือสาเหตุ.
     *
     * @param version  เวอร์ชันล่าสุด
     * @param evidence หลักฐาน
     */
    public record AddEvidenceBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                  @NotNull @Valid EvidenceBody evidence) {
    }

    /**
     * ตัวชี้วัด.
     *
     * @param version        เวอร์ชันล่าสุด
     * @param name           ชื่อ
     * @param definition     นิยาม
     * @param unit           หน่วย
     * @param baseline       ค่าฐาน
     * @param target         เป้าหมาย
     * @param usl            ขีดจำกัดบน (USL)
     * @param lsl            ขีดจำกัดล่าง (LSL)
     * @param ppbRef         อ้างอิง PPB
     * @param adjustmentNote หมายเหตุการปรับ
     * @param dataSource     แหล่งข้อมูล
     */
    public record MetricBody(@NotNull(message = VERSION_REQUIRED) Long version, String name, String definition,
                             String unit, Double baseline, Double target, Double usl, Double lsl, String ppbRef,
                             String adjustmentNote, String dataSource) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return MetricInput
         */
        public Commands.MetricInput toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.MetricInput(name, definition, unit, baseline, target, usl, lsl, ppbRef,
                    adjustmentNote, dataSource);
        }
    }

    /**
     * บทเรียนที่ได้รับ.
     *
     * @param version เวอร์ชันล่าสุด
     * @param lessons ข้อความ
     */
    public record LessonsBody(@NotNull(message = VERSION_REQUIRED) Long version,
                              @Size(max = 4000) String lessons) {
    }

    /**
     * รายการต้นทุน.
     *
     * @param version เวอร์ชันล่าสุด
     * @param items   รายการ
     */
    public record CostsBody(@NotNull(message = VERSION_REQUIRED) Long version,
                            @NotNull @Size(max = 200) List<Commands.CostItemInput> items) {
    }

    /**
     * ผลตรวจการเกิดซ้ำหลังปิด.
     *
     * @param version     เวอร์ชันล่าสุด
     * @param checkDate   วันที่ตรวจ
     * @param recurred    เกิดซ้ำหรือไม่
     * @param note        หมายเหตุ
     * @param evidenceUrl ลิงก์หลักฐาน
     */
    public record RecurrenceBody(@NotNull(message = VERSION_REQUIRED) Long version, LocalDate checkDate,
                                 boolean recurred, @Size(max = 4000) String note, String evidenceUrl) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return RecurrenceInput
         */
        public Commands.RecurrenceInput toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.RecurrenceInput(checkDate, recurred, note, evidenceUrl);
        }
    }

    /**
     * ปัญหาที่เสนอ (Problem Candidate).
     *
     * @param version     เวอร์ชันล่าสุด
     * @param no          ลำดับ (ว่าง = ต่อท้าย)
     * @param category    หมวดหมู่
     * @param description รายละเอียด
     * @param frequency   ความถี่
     * @param weight      น้ำหนัก (ว่าง = 1)
     * @param source      แหล่งที่มา
     */
    public record CandidateBody(@NotNull(message = VERSION_REQUIRED) Long version, Integer no, String category,
                                String description, int frequency, Double weight, String source) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return CandidateInput
         */
        public Commands.CandidateInput toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.CandidateInput(no, category, description, frequency, weight, source);
        }
    }

    /**
     * นำเข้าปัญหาจาก CSV.
     *
     * @param version เวอร์ชันล่าสุด
     * @param csv     เนื้อหา CSV (category,frequency,weight,description,source)
     * @param replace แทนที่รายการเดิมทั้งหมดหรือไม่
     */
    public record CandidateImportBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                      @NotNull(message = "ต้องระบุข้อมูล CSV") @Size(max = 100_000,
                                              message = "ข้อมูล CSV ต้องไม่เกิน 100,000 ตัวอักษร") String csv,
                                      boolean replace) {
    }

    /**
     * การคัดเลือกปัญหา.
     *
     * @param version              เวอร์ชันล่าสุด
     * @param selectedCandidateIds ปัญหาที่เลือก
     * @param decisionSummary      สรุปการตัดสินใจ
     * @param rationale            เหตุผล
     */
    public record SelectionBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                List<String> selectedCandidateIds, @Size(max = 4000) String decisionSummary,
                                @Size(max = 4000) String rationale) {
    }

    /**
     * อนุมัติการคัดเลือกปัญหา.
     *
     * @param version      เวอร์ชันล่าสุด
     * @param approvedDate วันที่อนุมัติ (ว่าง = วันนี้)
     */
    public record ApproveSelectionBody(@NotNull(message = VERSION_REQUIRED) Long version, LocalDate approvedDate) {
    }

    /**
     * คำขอที่มีความเห็นประกอบ.
     *
     * @param version เวอร์ชันล่าสุด
     * @param comment ความเห็น
     */
    public record CommentBody(@NotNull(message = VERSION_REQUIRED) Long version, @Size(max = 4000) String comment) {
    }

    /**
     * ส่งคืน/ตัดสาเหตุ.
     *
     * @param version เวอร์ชันล่าสุด
     * @param comment ความเห็น
     * @param exclude ตัดสาเหตุออก (REJECTED) แทนการส่งกลับเป็นสมมติฐาน
     */
    public record ReturnCauseBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                  @Size(max = 4000) String comment, boolean exclude) {
    }

    /**
     * สาเหตุ.
     *
     * @param version             เวอร์ชันล่าสุด
     * @param description         คำอธิบาย
     * @param category            หมวด
     * @param methodIds           วิธีวิเคราะห์ที่ใช้
     * @param analysisIds         ผลวิเคราะห์ที่อ้างอิง
     * @param confidence          ความมั่นใจ (1-5)
     * @param confidenceRationale เหตุผลของความมั่นใจ
     */
    public record CauseBody(@NotNull(message = VERSION_REQUIRED) Long version, String description, String category,
                            List<String> methodIds, List<String> analysisIds, Integer confidence,
                            String confidenceRationale) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return CauseInput
         */
        public Commands.CauseInput toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.CauseInput(description, category, methodIds, analysisIds, confidence,
                    confidenceRationale);
        }
    }

    /**
     * ผลการวิเคราะห์ (artifact).
     *
     * @param version  เวอร์ชันล่าสุด
     * @param kind     ชนิด
     * @param methodId วิธีวิเคราะห์
     * @param title    ชื่อ
     * @param causeIds สาเหตุที่เกี่ยวข้อง
     * @param data     ข้อมูลตามชนิด (มีฟิลด์ "type")
     */
    public record AnalysisBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull AnalysisKind kind,
                               String methodId, String title, List<String> causeIds,
                               @NotNull(message = "ต้องระบุข้อมูลการวิเคราะห์") AnalysisData data) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return AnalysisInput
         */
        public Commands.AnalysisInput toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.AnalysisInput(kind, methodId, title, causeIds, data);
        }
    }

    /**
     * มาตรการแก้ไข.
     *
     * @param version     เวอร์ชันล่าสุด
     * @param causeId     สาเหตุที่แก้
     * @param title       ชื่อ
     * @param description รายละเอียด
     * @param ownerId     ผู้รับผิดชอบ
     * @param dueDate     กำหนดเสร็จ
     * @param kpi         เกณฑ์วัดผล
     * @param standardize ต้องทำเป็นมาตรฐานหรือไม่
     */
    public record ActionBody(@NotNull(message = VERSION_REQUIRED) Long version, String causeId, String title,
                             String description, String ownerId, LocalDate dueDate, KpiCriteria kpi,
                             boolean standardize) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return ActionInput
         */
        public Commands.ActionInput toCommand() {
            // Step 1: คัดลอกค่า
            return new Commands.ActionInput(causeId, title, description, ownerId, dueDate, kpi, standardize);
        }
    }

    /**
     * อัปเดตความคืบหน้าของมาตรการ.
     *
     * @param version เวอร์ชันล่าสุด
     * @param status  สถานะใหม่ (IN_PROGRESS หรือ DONE)
     */
    public record ProgressBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull ActionStatus status) {
    }

    /**
     * บันทึกผลวัดประสิทธิผล.
     *
     * @param version        เวอร์ชันล่าสุด
     * @param measuredValue  ค่าที่วัดได้
     * @param sampleSize     ขนาดตัวอย่าง
     * @param dataSource     แหล่งข้อมูล
     * @param sameDefinition ใช้นิยามเดียวกับ baseline หรือไม่
     * @param comment        ความเห็น
     * @param evidence       หลักฐาน
     */
    public record EffectivenessBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                    @NotNull(message = "ต้องระบุค่าที่วัดได้") Double measuredValue,
                                    @Min(0) int sampleSize, String dataSource, boolean sameDefinition,
                                    @Size(max = 4000) String comment, List<@Valid EvidenceBody> evidence) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return EffectivenessInput
         */
        public Commands.EffectivenessInput toCommand() {
            // Step 1: คัดลอกค่าและแปลงหลักฐาน
            return new Commands.EffectivenessInput(measuredValue, sampleSize, dataSource, sameDefinition, comment,
                    EvidenceBody.toCommands(evidence));
        }
    }

    /**
     * ทบทวนผลประสิทธิผล.
     *
     * @param version เวอร์ชันล่าสุด
     * @param verdict ผล (PASS/FAIL)
     * @param comment ความเห็น
     */
    public record ReviewEffectivenessBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                          @NotNull Verdict verdict, @Size(max = 4000) String comment) {
    }

    /**
     * การตัดสินใจจากหน้ารออนุมัติ.
     *
     * @param type         ชนิดการอนุมัติ
     * @param carId        CAR
     * @param version      เวอร์ชันล่าสุด
     * @param targetId     เป้าหมาย (สาเหตุ/ผลวัด ฯลฯ)
     * @param decision     การตัดสินใจ
     * @param comment      ความเห็น
     * @param approvedDate วันที่อนุมัติ
     * @param evidence     หลักฐาน
     */
    public record DecisionBody(@NotNull Commands.ApprovalType type, @NotBlank String carId,
                               @NotNull(message = VERSION_REQUIRED) Long version, String targetId,
                               @NotNull Commands.Decision decision, @Size(max = 4000) String comment,
                               LocalDate approvedDate, List<@Valid EvidenceBody> evidence) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return Decide
         */
        public Commands.Decide toCommand() {
            // Step 1: คัดลอกค่าและแปลงหลักฐาน
            return new Commands.Decide(type, carId, version, targetId, decision, comment, approvedDate,
                    EvidenceBody.toCommands(evidence));
        }
    }

    /**
     * เลือกผู้กระทำ ("ทำงานในนามของ").
     *
     * @param userId id ผู้ใช้
     */
    public record ActorBody(@NotBlank(message = "ต้องเลือกผู้ใช้") String userId) {
    }

    /**
     * คำนวณ Pareto แบบไม่บันทึก.
     *
     * @param items รายการ
     */
    public record ParetoCalcBody(@NotNull @Size(max = 200) List<ParetoInput> items) {
    }

    /**
     * คำนวณ FMEA แบบไม่บันทึก.
     *
     * @param items รายการ
     */
    public record FmeaCalcBody(@NotNull @Size(max = 200) List<FmeaItem> items) {
    }

    /**
     * คำนวณสถิติแบบไม่บันทึก.
     *
     * @param data ข้อมูลสถิติ
     */
    public record StatisticsCalcBody(@NotNull StatisticsData data) {
    }

    /**
     * แก้ไขการตั้งค่าทั่วไป.
     *
     * @param version              เวอร์ชันของการตั้งค่า
     * @param teams                ทีม
     * @param processes            กระบวนการ
     * @param scoreLevels          ระดับคะแนน
     * @param metricTemplates      แม่แบบตัวชี้วัด
     * @param odcOptions           ตัวเลือก ODC
     * @param dataTypes            ชนิดข้อมูลปัญหา
     * @param alertDaysDefault     วันแจ้งเตือนเริ่มต้น
     * @param alertDaysByPriority  วันแจ้งเตือนตามความสำคัญ
     * @param followUpDaysDefault  ระยะติดตามหลังปิดเริ่มต้น
     * @param longHoldDays         เกณฑ์พักนาน
     * @param yearFormat           รูปแบบปี (BE/CE)
     * @param carCodePattern       รูปแบบรหัส CAR
     * @param fmeaHighSeverity     ระดับ severity สูง
     * @param fmeaRpnThreshold     เกณฑ์ RPN
     * @param minSampleSizeWarning ขนาดตัวอย่างต่ำสุดก่อนเตือน
     */
    public record SettingsBody(@NotNull(message = VERSION_REQUIRED) Long version, List<String> teams,
                               List<String> processes, List<ScoreLevel> scoreLevels,
                               List<MetricTemplate> metricTemplates, OdcOptions odcOptions, List<String> dataTypes,
                               @Min(0) @Max(365) Integer alertDaysDefault, Map<Priority, Integer> alertDaysByPriority,
                               @Min(1) @Max(3650) Integer followUpDaysDefault, @Min(1) @Max(3650) Integer longHoldDays,
                               YearFormat yearFormat, @Size(max = 100) String carCodePattern,
                               @Min(1) @Max(10) Integer fmeaHighSeverity, @Min(1) @Max(1000) Integer fmeaRpnThreshold,
                               @Min(2) @Max(10000) Integer minSampleSizeWarning) {
    }

    /**
     * บันทึกผู้ใช้.
     *
     * @param version เวอร์ชันของการตั้งค่า
     * @param user    ผู้ใช้
     */
    public record UserBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull User user) {
    }

    /**
     * บันทึกโครงการ.
     *
     * @param version เวอร์ชันของการตั้งค่า
     * @param project โครงการ
     */
    public record ProjectBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull Project project) {
    }

    /**
     * บันทึก Organizational Focus.
     *
     * @param version เวอร์ชันของการตั้งค่า
     * @param focus   รายการ
     */
    public record FocusBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull OrganizationalFocus focus) {
    }

    /**
     * บันทึกวิธีวิเคราะห์ในแคตตาล็อก.
     *
     * @param version เวอร์ชันของการตั้งค่า
     * @param method  วิธีวิเคราะห์
     */
    public record MethodBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull AnalysisMethod method) {
    }
}
