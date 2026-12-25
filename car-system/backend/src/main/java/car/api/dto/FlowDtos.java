package car.api.dto;

import car.application.flow.FlowCommands;
import car.application.flow.FlowViews;
import car.domain.flow.CarFlow;
import car.domain.flow.ConfirmedCause;
import car.domain.flow.EffectivenessMeasure;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowAnalysis;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowScope;
import car.domain.flow.FlowSelection;
import car.domain.flow.ProblemGroup;
import car.domain.flow.ScopeMode;
import car.domain.flow.Technique;
import car.domain.flow.rootcause.FishboneAnalysis;
import car.domain.flow.rootcause.FishboneCategory;
import car.domain.flow.rootcause.FishboneItem;
import car.domain.flow.rootcause.FiveWhysAnalysis;
import car.domain.flow.rootcause.FmeaAnalysis;
import car.domain.flow.rootcause.FmeaItem;
import car.domain.flow.rootcause.ItemSource;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseItem;
import car.domain.flow.rootcause.RootCauseMethodType;
import car.domain.flow.rootcause.RootCauseState;
import car.domain.flow.rootcause.WhyItem;
import car.domain.model.CarLevel;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * DTO ของ CAR Flow API (/api/v1/flows). Jakarta Validation ตรวจรูปแบบพื้นฐาน; กติกาของแต่ละขั้นตรวจใน domain
 * ({@code FlowValidator}) ซึ่งตอบ 400 พร้อมรายการ field error ในรูปแบบเดียวกัน.
 */
public final class FlowDtos {

    /** ข้อความเมื่อไม่ส่ง version */
    static final String VERSION_REQUIRED = "ต้องระบุ version";
    /** รูปแบบรหัส (ป้องกันอักขระพิเศษ) */
    static final String CODE_PATTERN = "^[A-Za-z0-9._-]{1,50}$";

    private FlowDtos() {
    }

    // ------------------------------------------------------------------------------------------------
    // Requests
    // ------------------------------------------------------------------------------------------------

    /**
     * ขั้นที่ 1 (สร้าง/แก้ไข).
     *
     * @param version      version (ไม่ต้องส่งตอนสร้าง)
     * @param title        ชื่อ CAR
     * @param level        ระดับ
     * @param mode         วิธีกำหนดขอบเขต
     * @param projectCodes โครงการ
     * @param from         วันเริ่ม
     * @param to           วันสิ้นสุด
     * @param technique    เทคนิค
     */
    public record ScopeBody(Long version, @NotBlank(message = "กรุณากรอกชื่อ CAR") @Size(max = 200) String title,
                            @NotNull(message = "กรุณาเลือกระดับ CAR") CarLevel level,
                            @NotNull(message = "กรุณาเลือกวิธีกำหนดขอบเขต") ScopeMode mode,
                            @Size(max = 50) List<@Pattern(regexp = CODE_PATTERN) String> projectCodes,
                            LocalDate from, LocalDate to,
                            @NotNull(message = "กรุณาเลือกเทคนิค") Technique technique) {

        /**
         * แปลงเป็นคำสั่ง.
         *
         * @return คำสั่ง
         */
        public FlowCommands.Scope toCommand() {
            // Step 1: วันที่ใช้เฉพาะ DATE_RANGE เพื่อไม่ให้ขอบเขตกำกวม
            boolean range = mode == ScopeMode.DATE_RANGE;
            return new FlowCommands.Scope(title, new FlowScope(level, mode, range ? List.of() : projectCodes,
                    range ? from : null, range ? to : null), technique);
        }
    }

    /**
     * ขั้นที่ 2.
     *
     * @param version     version
     * @param problems    ปัญหา
     * @param columnOrder ลำดับคอลัมน์
     */
    public record ProblemsBody(@NotNull(message = VERSION_REQUIRED) Long version,
                               @NotNull @Size(max = 500) List<@Valid @NotNull FlowProblem> problems,
                               @Size(max = 20) List<@NotBlank String> columnOrder) {
    }

    /**
     * ขั้นที่ 3.
     *
     * @param version version
     * @param groups  กลุ่ม
     */
    public record GroupsBody(@NotNull(message = VERSION_REQUIRED) Long version,
                             @NotNull @Size(max = 500) List<@Valid @NotNull ProblemGroup> groups) {
    }

    /**
     * ขั้นที่ 4.
     *
     * @param version   version
     * @param technique เทคนิค
     * @param alpha     alpha
     * @param weights   น้ำหนักต่อหมวด
     */
    public record CalculationBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                  @NotNull(message = "กรุณาเลือกเทคนิค") Technique technique,
                                  @NotNull(message = "กรุณาเลือก alpha") Double alpha,
                                  @NotNull @Size(max = 500) Map<String, Double> weights) {
    }

    /**
     * ขั้นที่ 5.
     *
     * @param version version
     * @param groupIds หมวดที่เลือกตามลำดับ
     * @param groupId  หมวดเดี่ยวจาก client รุ่นเก่า
     * @param reason  เหตุผล
     */
    public record SelectionBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                @Size(max = 500) List<@Size(max = 100) String> groupIds,
                                @Size(max = 100) String groupId, @Size(max = 2000) String reason) {
        public List<String> selectedGroupIds() {
            if (groupIds != null) return groupIds;
            return groupId == null ? List.of() : List.of(groupId);
        }
    }

    /**
     * ขั้นที่ 6 — สร้างอัตโนมัติ.
     *
     * @param version    version
     * @param method     วิธี
     * @param useLlm     ขอใช้ LLM
     * @param llmConsent ยินยอมส่งข้อมูลให้ LLM
     */
    public record GenerateRootCauseBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                        @NotNull(message = "กรุณาเลือกวิธีวิเคราะห์") RootCauseMethodType method,
                                        boolean useLlm, boolean llmConsent) {
    }

    /**
     * ขั้นที่ 6 — บันทึก.
     *
     * @param version  version
     * @param analysis ผลที่แก้ไข
     */
    public record RootCauseBody(@NotNull(message = VERSION_REQUIRED) Long version, @NotNull @Valid RootCauseDto analysis) {
    }

    /**
     * คำขอที่มีแค่ version (เช่น Reset).
     *
     * @param version version
     */
    public record VersionBody(@NotNull(message = VERSION_REQUIRED) Long version) {
    }

    /**
     * ขั้นที่ 7.
     *
     * @param version version
     * @param causes  สาเหตุที่ยืนยัน
     */
    public record CausesBody(@NotNull(message = VERSION_REQUIRED) Long version,
                             @NotNull @Size(max = 100) List<@Valid @NotNull ConfirmedCause> causes) {
    }

    /**
     * ขั้นที่ 8.
     *
     * @param version version
     * @param actions มาตรการ
     * @param confirm ยืนยันชุดมาตรการ
     */
    public record ActionsBody(@NotNull(message = VERSION_REQUIRED) Long version,
                              @NotNull @Size(max = 100) List<@Valid @NotNull FlowAction> actions, boolean confirm) {
    }

    /**
     * ขั้นที่ 9.
     *
     * @param version    version
     * @param measures   ตัวชี้วัด
     * @param checkedOn  วันที่ตรวจ
     * @param conclusion สรุปผล
     */
    public record EffectivenessBody(@NotNull(message = VERSION_REQUIRED) Long version,
                                    @NotNull @Size(max = 50) List<@Valid @NotNull EffectivenessMeasure> measures,
                                    LocalDate checkedOn, @Size(max = 2000) String conclusion) {
    }

    // ------------------------------------------------------------------------------------------------
    // Root cause (รูปแบบเรียบเดียวกันทุกวิธี — TypeScript ใช้ได้ง่าย)
    // ------------------------------------------------------------------------------------------------

    /**
     * ผลวิเคราะห์สาเหตุ.
     *
     * @param method วิธี
     * @param items  รายการ
     */
    public record RootCauseDto(@NotNull RootCauseMethodType method, @NotNull @Size(max = 60) List<@Valid @NotNull RootCauseItemDto> items) {

        /**
         * จาก domain.
         *
         * @param a ผลวิเคราะห์ (อาจเป็น null)
         * @return DTO หรือ null
         */
        public static RootCauseDto of(RootCauseAnalysis a) {
            return a == null ? null : new RootCauseDto(a.method(), a.items().stream().map(RootCauseItemDto::of).toList());
        }

        /**
         * เป็น domain (source จาก client ถูกละทิ้ง — ระบบกำหนดเองใน RootCauseMerger).
         *
         * @return ผลวิเคราะห์
         */
        public RootCauseAnalysis toDomain() {
            // Step 1: แปลงตามวิธีด้วย switch expression
            return switch (method) {
                case FISHBONE -> new FishboneAnalysis(items.stream()
                        .map(i -> new FishboneItem(i.id(), i.category(), i.cause(), ItemSource.USER_ADDED)).toList());
                case FIVE_WHYS -> new FiveWhysAnalysis(items.stream()
                        .map(i -> new WhyItem(i.id(), i.level() == null ? 0 : i.level(), i.question(), i.answer(), ItemSource.USER_ADDED))
                        .toList());
                case FMEA -> new FmeaAnalysis(items.stream()
                        .map(i -> new FmeaItem(i.id(), i.failureMode(), i.effect(), i.cause(), nz(i.severity()), nz(i.occurrence()),
                                nz(i.detection()), ItemSource.USER_ADDED))
                        .toList());
            };
        }

        private static int nz(Integer v) {
            return v == null ? 0 : v;
        }
    }

    /**
     * รายการสาเหตุแบบเรียบ (ช่องที่ไม่เกี่ยวกับวิธีเป็น null).
     *
     * @param id          รหัส
     * @param source      ที่มา (อ่านอย่างเดียว)
     * @param category    กิ่ง 6M (Fishbone)
     * @param cause       สาเหตุ (Fishbone/FMEA)
     * @param level       ลำดับ Why (5 Whys)
     * @param question    คำถาม (5 Whys)
     * @param answer      คำตอบ (5 Whys)
     * @param failureMode รูปแบบความล้มเหลว (FMEA)
     * @param effect      ผลกระทบ (FMEA)
     * @param severity    S (FMEA)
     * @param occurrence  O (FMEA)
     * @param detection   D (FMEA)
     * @param rpn         S×O×D (อ่านอย่างเดียว)
     */
    public record RootCauseItemDto(@NotBlank @Size(max = 50) String id, ItemSource source, FishboneCategory category,
                                   @Size(max = 500) String cause, Integer level, @Size(max = 500) String question,
                                   @Size(max = 500) String answer, @Size(max = 500) String failureMode,
                                   @Size(max = 500) String effect, Integer severity, Integer occurrence, Integer detection,
                                   Integer rpn) {

        /**
         * จาก domain (pattern matching บน sealed interface).
         *
         * @param item รายการ
         * @return DTO
         */
        public static RootCauseItemDto of(RootCauseItem item) {
            return switch (item) {
                case FishboneItem f -> new RootCauseItemDto(f.id(), f.source(), f.category(), f.cause(), null, null, null,
                        null, null, null, null, null, null);
                case WhyItem w -> new RootCauseItemDto(w.id(), w.source(), null, null, w.level(), w.question(), w.answer(),
                        null, null, null, null, null, null);
                case FmeaItem m -> new RootCauseItemDto(m.id(), m.source(), null, m.cause(), null, null, null, m.failureMode(),
                        m.effect(), m.severity(), m.occurrence(), m.detection(), m.rpn());
            };
        }
    }

    // ------------------------------------------------------------------------------------------------
    // Responses
    // ------------------------------------------------------------------------------------------------

    /**
     * สถานะขั้นที่ 6.
     *
     * @param system      ค่าระบบ
     * @param current     ค่าปัจจุบัน
     * @param generator   ตัวสร้างที่ใช้
     * @param note        หมายเหตุ
     * @param generatedAt เวลาสร้าง
     */
    public record RootCauseStateDto(RootCauseDto system, RootCauseDto current, ItemSource generator, String note,
                                    OffsetDateTime generatedAt) {
    }

    /**
     * ตัวชี้วัดพร้อมผลที่คำนวณ.
     *
     * @param id            รหัส
     * @param metric        ตัวชี้วัด
     * @param before        ค่าก่อน
     * @param after         ค่าหลัง
     * @param lowerIsBetter ค่าน้อยดีกว่า
     * @param improved      ดีขึ้นหรือไม่
     * @param changePercent ร้อยละที่ดีขึ้น
     */
    public record MeasureDto(String id, String metric, double before, double after, boolean lowerIsBetter, boolean improved,
                             Double changePercent) {
    }

    /**
     * ผลตรวจประสิทธิผล.
     *
     * @param measures   ตัวชี้วัด
     * @param checkedOn  วันที่ตรวจ
     * @param conclusion สรุป
     * @param effective  ทุกตัวชี้วัดดีขึ้น
     */
    public record EffectivenessDto(List<MeasureDto> measures, LocalDate checkedOn, String conclusion, boolean effective) {
    }

    /**
     * รายละเอียด CAR Flow.
     *
     * @param id               รหัส
     * @param code             รหัสที่แสดง
     * @param title            ชื่อ
     * @param level            ระดับ
     * @param scope            ขอบเขต
     * @param technique        เทคนิค
     * @param alpha            alpha
     * @param problems         ปัญหา
     * @param columnOrder      ลำดับคอลัมน์
     * @param groups           กลุ่ม
     * @param weights          น้ำหนัก
     * @param selection        การเลือก
     * @param rootCause        สาเหตุราก
     * @param causes           สาเหตุที่ยืนยัน
     * @param actions          มาตรการ
     * @param actionsConfirmed ยืนยันมาตรการแล้ว
     * @param effectiveness    ผลประสิทธิผล
     * @param completedStep    ขั้นที่ผ่าน
     * @param version          version
     * @param createdBy        ผู้สร้าง
     * @param createdAt        เวลาสร้าง
     * @param updatedAt        เวลาแก้ไข
     * @param analysis         ผลขั้นที่ 4
     * @param proposal         Action Proposal Summary
     * @param canEdit          แก้ไขได้หรือไม่
     * @param llmAvailable     ระบบเปิด LLM หรือไม่
     */
    public record FlowProblemDto(String id, String name, String category, String projectCode, String projectId,
                                 String description, int frequency, String weight, String metricValue,
                                 String sourceFileName, String sourceSheetName) {
        public static FlowProblemDto of(FlowProblem problem) {
            return new FlowProblemDto(problem.id(), problem.name(), problem.category(), problem.projectCode(),
                    problem.projectId(), problem.description(), problem.frequency(),
                    problem.weight() == null ? null : problem.weight().toPlainString(),
                    problem.metricValue() == null ? null : problem.metricValue().toPlainString(),
                    problem.sourceFileName(), problem.sourceSheetName());
        }
    }

    public record FlowDetailResponse(String id, String code, String title, CarLevel level, FlowScope scope,
                                     Technique technique, double alpha, List<FlowProblemDto> problems, List<String> columnOrder,
                                     List<ProblemGroup> groups, Map<String, Double> weights, FlowSelection selection,
                                     RootCauseStateDto rootCause, List<ConfirmedCause> causes, List<FlowAction> actions,
                                     boolean actionsConfirmed, EffectivenessDto effectiveness, int completedStep, long version,
                                     String createdBy, OffsetDateTime createdAt, OffsetDateTime updatedAt,
                                     FlowAnalysis analysis, FlowViews.ActionProposal proposal, boolean canEdit,
                                     boolean llmAvailable) {

        /**
         * จากมุมมองของ application.
         *
         * @param d รายละเอียด
         * @return DTO
         */
        public static FlowDetailResponse of(FlowViews.FlowDetail d) {
            // Step 1: แปลงส่วนที่ต้องจัดรูป (root cause / effectiveness)
            CarFlow f = d.flow();
            RootCauseState rc = f.rootCause();
            RootCauseStateDto rcDto = rc == null ? null
                    : new RootCauseStateDto(RootCauseDto.of(rc.system()), RootCauseDto.of(rc.current()), rc.generator(), rc.note(),
                    rc.generatedAt());
            EffectivenessResult e = f.effectiveness();
            EffectivenessDto eDto = e == null ? null : new EffectivenessDto(e.measures().stream()
                    .map(m -> new MeasureDto(m.id(), m.metric(), m.before(), m.after(), m.lowerIsBetter(), m.improved(),
                            m.changePercent())).toList(), e.checkedOn(), e.conclusion(), e.effective());
            return new FlowDetailResponse(f.id(), f.code(), f.title(), f.level(), f.scope(), f.technique(), f.alpha(),
                    f.problems().stream().map(FlowProblemDto::of).toList(), f.columnOrder(), f.groups(), f.weights(),
                    f.selection(), rcDto, f.causes(), f.actions(),
                    f.actionsConfirmed(), eDto, f.completedStep(), f.version(), f.createdBy(), f.createdAt(), f.updatedAt(),
                    d.analysis(), d.proposal(), d.canEdit(), d.llmAvailable());
        }
    }
}
