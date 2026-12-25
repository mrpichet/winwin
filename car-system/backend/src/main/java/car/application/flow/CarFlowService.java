package car.application.flow;

import car.application.flow.FlowViews.ActionProposal;
import car.application.flow.FlowViews.FlowDetail;
import car.application.flow.FlowViews.FlowListItem;
import car.application.flow.FlowViews.ProposalAction;
import car.application.flow.FlowViews.ProposalCause;
import car.application.port.AuditLogRepository;
import car.application.port.CarRepository;
import car.application.port.CurrentUserService;
import car.application.port.FlowRepository;
import car.application.port.ProblemRecordRepository;
import car.application.port.SettingsRepository;
import car.application.support.Ids;
import car.domain.error.AccessDeniedException;
import car.domain.error.DomainValidationException;
import car.domain.error.FieldError;
import car.domain.error.NotFoundException;
import car.domain.error.VersionConflictException;
import car.domain.flow.CarFlow;
import car.domain.flow.CategoryScore;
import car.domain.flow.ChiSquareTest;
import car.domain.flow.ConfirmedCause;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.FlowAccessPolicy;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowAnalysis;
import car.domain.flow.FlowAnalyzer;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowScope;
import car.domain.flow.FlowSelection;
import car.domain.flow.FlowStep;
import car.domain.flow.FlowValidator;
import car.domain.flow.ProblemGroup;
import car.domain.flow.ProblemGrouper;
import car.domain.flow.ScopeMode;
import car.domain.flow.TextSimilarity;
import car.domain.flow.rootcause.PastCause;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseGenerator;
import car.domain.flow.rootcause.RootCauseMerger;
import car.domain.flow.rootcause.RootCauseRequest;
import car.domain.flow.rootcause.RootCauseSchema;
import car.domain.flow.rootcause.RootCauseState;
import car.domain.model.AnalysisRound;
import car.domain.model.AuditEntry;
import car.domain.model.Car;
import car.domain.model.CauseStatus;
import car.domain.model.ProblemCandidate;
import car.domain.model.Project;
import car.domain.model.Settings;
import car.domain.model.User;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Use case ของ CAR Flow 9 ขั้นตอน — ชุดเดียวใช้ทั้ง Organization CAR และ Project CAR.
 *
 * <p>ทุกการแก้ไขทำตามลำดับเดียวกัน: ผู้กระทำ → สิทธิ์ → version → ผ่านขั้นก่อนหน้าแล้ว → ตรวจข้อมูลของขั้น →
 * สร้างสำเนาใหม่ → บันทึกแบบ optimistic → AuditLog. ถ้าข้อมูลของขั้นเปลี่ยน ขั้นหลังจากนั้นต้องยืนยันใหม่
 * (completedStep ถูกตั้งเป็นขั้นที่บันทึก) แต่ข้อมูลเดิมยังอยู่ให้แก้ต่อได้.</p>
 */
public class CarFlowService {

    /** เกณฑ์ความคล้ายของชื่อหมวดเพื่อดึงสาเหตุจาก CAR ก่อนหน้า */
    public static final double PAST_CATEGORY_THRESHOLD = 0.5;

    private final FlowRepository flows;
    private final ProblemRecordRepository problemRecords;
    private final CarRepository cars;
    private final SettingsRepository settings;
    private final AuditLogRepository audit;
    private final CurrentUserService currentUser;
    private final RootCauseGenerator ruleGenerator;
    private final RootCauseGenerator llmGenerator;
    private final Clock clock;

    /**
     * สร้าง service.
     *
     * @param flows          ที่เก็บ CAR Flow
     * @param problemRecords ทะเบียนปัญหา
     * @param cars           CAR เดิม (ใช้หาสาเหตุในอดีต)
     * @param settings       การตั้งค่า (ผู้ใช้/โครงการ)
     * @param audit          AuditLog
     * @param currentUser    ผู้กระทำปัจจุบัน
     * @param ruleGenerator  ตัวสร้างสาเหตุแบบกฎ (ค่าเริ่มต้น)
     * @param llmGenerator   ตัวสร้างสาเหตุแบบ LLM (null = ปิด)
     * @param clock          นาฬิกา
     */
    public CarFlowService(FlowRepository flows, ProblemRecordRepository problemRecords, CarRepository cars,
                          SettingsRepository settings, AuditLogRepository audit, CurrentUserService currentUser,
                          RootCauseGenerator ruleGenerator, RootCauseGenerator llmGenerator, Clock clock) {
        this.flows = flows;
        this.problemRecords = problemRecords;
        this.cars = cars;
        this.settings = settings;
        this.audit = audit;
        this.currentUser = currentUser;
        this.ruleGenerator = ruleGenerator;
        this.llmGenerator = llmGenerator;
        this.clock = clock;
    }

    // ------------------------------------------------------------------------------------------------
    // อ่าน
    // ------------------------------------------------------------------------------------------------

    /**
     * รายการ CAR Flow ที่ผู้ใช้ปัจจุบันมีสิทธิ์ดู.
     *
     * @return รายการเรียงจากแก้ไขล่าสุด
     */
    public List<FlowListItem> list() {
        return flows.findAllFlows().stream()
                .sorted(Comparator.comparing(CarFlow::updatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(f -> new FlowListItem(f.id(), f.code(), f.title(), f.level(), scopeLabel(f.scope()), f.completedStep(),
                        f.updatedAt(), f.version(), true))
                .toList();
    }

    /**
     * รายละเอียด CAR Flow.
     *
     * @param id รหัส
     * @return รายละเอียดพร้อมผลวิเคราะห์
     */
    public FlowDetail get(String id) {
        CarFlow flow = load(id);
        User actor = currentUser.currentUser().orElse(null);
        return detail(flow, actor);
    }

    /** ลบ CAR Flow ที่ผู้ใช้มีสิทธิ์แก้ไข โดยตรวจ version ก่อนลบและบันทึก audit log. */
    public void delete(String id, long version) {
        User actor = requireActor();
        CarFlow flow = load(id);
        requireEdit(actor, flow.scope());
        if (flow.version() != version) {
            throw new VersionConflictException(version, flow.version());
        }
        flows.deleteFlow(id, version);
        log(actor, flow, "FLOW_DELETE", "ลบ CAR Flow");
    }

    /**
     * เสนอการจัดกลุ่ม (ไม่บันทึก).
     *
     * @param id รหัส
     * @return กลุ่มที่ระบบเสนอ
     */
    public List<ProblemGroup> suggestGroups(String id) {
        // Step 1: ต้องแก้ไขได้และผ่านขั้นที่ 2 แล้ว
        CarFlow flow = load(id);
        requireEdit(requireActor(), flow.scope());
        throwIfAny(FlowValidator.reachable(flow, FlowStep.GROUPING));
        return ProblemGrouper.suggest(flow.problems(), "g");
    }

    // ------------------------------------------------------------------------------------------------
    // ขั้นที่ 1–9
    // ------------------------------------------------------------------------------------------------

    /**
     * ขั้นที่ 1 (สร้างใหม่): กำหนดขอบเขตและเทคนิค แล้วดึงปัญหาในขอบเขตจากทะเบียนปัญหา.
     *
     * @param cmd คำสั่ง
     * @return รายละเอียด CAR ที่สร้าง
     */
    public FlowDetail create(FlowCommands.Scope cmd) {
        // Step 1: ผู้กระทำ ตรวจข้อมูล และสิทธิ์
        User actor = requireActor();
        validateScope(cmd);
        requireEdit(actor, cmd.scope());
        // Step 2: สร้าง flow พร้อมปัญหาในขอบเขต
        OffsetDateTime now = OffsetDateTime.now(clock);
        CarFlow flow = new CarFlow(Ids.next("flow"), nextCode(now), cmd.title().trim(), cmd.scope(), cmd.technique(),
                ChiSquareTest.DEFAULT_ALPHA, problemsInScope(cmd.scope(), actor), CarFlow.DEFAULT_COLUMNS, List.of(),
                Map.of(), null, null, List.of(), List.of(), false, null, FlowStep.SCOPE.number(), 0, actor.id(), now, now);
        CarFlow saved = flows.insertFlow(flow);
        log(actor, saved, "FLOW_CREATE", "สร้าง " + saved.level().thaiLabel() + ": " + scopeLabel(saved.scope()));
        return detail(saved, actor);
    }

    /**
     * ขั้นที่ 1 (แก้ไข): เปลี่ยนขอบเขตจะดึงปัญหาใหม่และล้างการจัดกลุ่ม.
     *
     * @param id      รหัส
     * @param version version ที่ผู้ใช้เห็น
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail updateScope(String id, long version, FlowCommands.Scope cmd) {
        return mutate(id, version, FlowStep.SCOPE, "FLOW_SCOPE", (flow, actor) -> {
            // Step 1: ตรวจข้อมูลและสิทธิ์ของขอบเขตใหม่ (ห้ามเปลี่ยนไปยังขอบเขตที่ไม่มีสิทธิ์)
            validateScope(cmd);
            requireEdit(actor, cmd.scope());
            // Step 2: ถ้าขอบเขตเปลี่ยน ดึงปัญหาใหม่และล้างข้อมูลที่ขึ้นกับปัญหา
            CarFlow.Builder b = flow.toBuilder().title(cmd.title().trim()).technique(cmd.technique());
            if (!cmd.scope().equals(flow.scope())) {
                b.scope(cmd.scope()).problems(problemsInScope(cmd.scope(), actor)).groups(List.of()).weights(Map.of())
                        .selection(null);
            }
            return b.build();
        });
    }

    /**
     * ขั้นที่ 2: บันทึกตารางปัญหาและลำดับคอลัมน์.
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveProblems(String id, long version, FlowCommands.Problems cmd) {
        return mutate(id, version, FlowStep.PROBLEMS, "FLOW_PROBLEMS", (flow, actor) -> {
            // Step 1: ตรวจข้อมูลทุกแถว
            List<FlowProblem> problems = cmd.problems() == null ? List.of() : cmd.problems().stream().map(CarFlowService::trim).toList();
            throwIfAny(FlowValidator.problems(problems, cmd.columnOrder(), flow.scope(), projectCodes()));
            // Step 2: ตัดปัญหาที่ถูกลบออกจากกลุ่มเดิม
            Set<String> ids = problems.stream().map(FlowProblem::id).collect(Collectors.toSet());
            List<ProblemGroup> groups = flow.groups().stream()
                    .map(g -> new ProblemGroup(g.id(), g.name(), g.problemIds().stream().filter(ids::contains).toList(), g.origin()))
                    .filter(g -> !g.problemIds().isEmpty()).toList();
            return flow.toBuilder().problems(problems).columnOrder(cmd.columnOrder()).groups(groups).build();
        });
    }

    /**
     * ขั้นที่ 3: บันทึกกลุ่ม (หมวด) ที่ผู้ใช้ยืนยัน/แก้ไข.
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveGroups(String id, long version, FlowCommands.Groups cmd) {
        return mutate(id, version, FlowStep.GROUPING, "FLOW_GROUPS", (flow, actor) -> {
            // Step 1: ตรวจว่าครอบคลุมทุกปัญหาและชื่อไม่ซ้ำ
            List<ProblemGroup> groups = cmd.groups() == null ? List.of() : cmd.groups().stream()
                    .map(g -> new ProblemGroup(g.id(), g.name() == null ? null : g.name().trim(), g.problemIds(),
                            g.origin() == null ? car.domain.flow.GroupOrigin.USER : g.origin()))
                    .toList();
            throwIfAny(FlowValidator.groups(groups, flow.problems()));
            // Step 2: ซิงก์ชื่อกลุ่มจากขั้นที่ 3 กลับไปอัปเดตคอลัมน์ category ของแต่ละปัญหาในขั้นที่ 2
            Map<String, String> groupNameByProblemId = new HashMap<>();
            for (ProblemGroup g : groups) {
                for (String pid : g.problemIds()) {
                    groupNameByProblemId.put(pid, g.name());
                }
            }
            List<FlowProblem> syncedProblems = flow.problems().stream()
                    .map(p -> {
                        String newCategory = groupNameByProblemId.getOrDefault(p.id(), "");
                        if (newCategory.equals(p.category())) {
                            return p;
                        }
                        return new FlowProblem(p.id(), p.name(), newCategory, p.projectCode(), p.projectId(),
                                p.description(), p.frequency(), p.weight(), p.metricValue(),
                                p.sourceFileName(), p.sourceSheetName());
                    })
                    .toList();
            // Step 3: น้ำหนักของหมวดใหม่ = ค่าเฉลี่ยน้ำหนักของปัญหาในหมวด (ผู้ใช้ปรับได้ในขั้นที่ 4)
            Map<String, Double> weights = new HashMap<>();
            for (ProblemGroup g : groups) {
                weights.put(g.id(), flow.weights().containsKey(g.id()) ? flow.weights().get(g.id()) : defaultWeight(flow, g));
            }
            FlowSelection sel = null;
            if (flow.selection() != null) {
                List<String> retained = flow.selection().groupIds().stream()
                        .filter(selectedId -> groups.stream().anyMatch(g -> g.id().equals(selectedId))).toList();
                if (!retained.isEmpty()) {
                    sel = new FlowSelection(retained, flow.selection().recommendedGroupId(),
                            retained.size() == 1 && retained.getFirst().equals(flow.selection().recommendedGroupId()),
                            flow.selection().reason());
                }
            }
            return flow.toBuilder().problems(syncedProblems).groups(groups).weights(weights).selection(sel).build();
        });
    }

    /**
     * ขั้นที่ 4: บันทึกน้ำหนัก เทคนิค และ alpha (ผลคำนวณอยู่ใน {@link FlowDetail#analysis()}).
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveCalculation(String id, long version, FlowCommands.Calculation cmd) {
        return mutate(id, version, FlowStep.CALCULATION, "FLOW_CALCULATION", (flow, actor) -> {
            // Step 1: ตรวจน้ำหนักทุกหมวด
            throwIfAny(FlowValidator.calculation(cmd.weights(), flow.groups(), cmd.technique(), cmd.alpha()));
            return flow.toBuilder().technique(cmd.technique()).alpha(cmd.alpha()).weights(cmd.weights()).build();
        });
    }

    /**
     * ขั้นที่ 5: เลือกหมวดที่จะแก้ (ตามผล หรือเลือกอื่นพร้อมเหตุผล).
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveSelection(String id, long version, FlowCommands.Selection cmd) {
        return mutate(id, version, FlowStep.SELECTION, "FLOW_SELECTION", (flow, actor) -> {
            // Step 1: เทียบกับคำแนะนำของระบบ ณ ตอนนี้
            String recommended = FlowAnalyzer.analyze(flow).recommendedGroupId();
            throwIfAny(FlowValidator.selection(cmd.groupIds(), cmd.reason(), recommended, flow.groups()));
            boolean follows = cmd.groupIds().size() == 1 && cmd.groupIds().getFirst().equals(recommended);
            String reason = cmd.reason() == null || cmd.reason().isBlank() ? null : cmd.reason().trim();
            return flow.toBuilder().selection(new FlowSelection(cmd.groupIds(), recommended, follows, reason)).build();
        });
    }

    /**
     * ขั้นที่ 6: สร้างผลวิเคราะห์สาเหตุอัตโนมัติ (RuleBased เป็นค่าเริ่มต้น, LLM เมื่อเปิดใช้และผู้ใช้ยินยอม).
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด (ค่าระบบและค่าปัจจุบันเท่ากัน)
     */
    public FlowDetail generateRootCause(String id, long version, FlowCommands.GenerateRootCause cmd) {
        return mutate(id, version, FlowStep.ROOT_CAUSE, "FLOW_ROOT_CAUSE_GENERATE", (flow, actor) -> {
            // Step 1: ตรวจวิธีและความยินยอม
            if (cmd.method() == null) {
                throw new DomainValidationException("method", "กรุณาเลือกวิธีวิเคราะห์สาเหตุ");
            }
            if (cmd.useLlm() && !cmd.llmConsent()) {
                throw new DomainValidationException("llmConsent", "ต้องยืนยันความยินยอมก่อนส่งข้อมูลปัญหาให้ LLM");
            }
            // Step 2: เตรียมข้อมูลนำเข้า (ข้อความปัญหาถือเป็น untrusted — ส่งเป็นข้อมูลเท่านั้น)
            RootCauseRequest request = rootCauseRequest(flow, cmd.method());
            // Step 3: เลือกตัวสร้าง พร้อม fallback อัตโนมัติ
            FallbackRootCauseGenerator.Generated g;
            if (cmd.useLlm() && llmGenerator != null) {
                g = new FallbackRootCauseGenerator(llmGenerator, ruleGenerator).generate(request);
            } else {
                g = new FallbackRootCauseGenerator.Generated(ruleGenerator.generate(request), ruleGenerator.source(),
                        cmd.useLlm() ? "LLM ปิดอยู่ในการตั้งค่าระบบ จึงใช้ระบบกฎ" : null);
            }
            RootCauseState state = new RootCauseState(g.analysis(), g.analysis(), g.source(), g.note(), OffsetDateTime.now(clock));
            return flow.toBuilder().rootCause(state).build();
        }, true);
    }

    /**
     * ขั้นที่ 6: บันทึกรายการที่ผู้ใช้เพิ่ม/ลบ/แก้ไข (ระบบกำหนด source เอง).
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveRootCause(String id, long version, FlowCommands.SaveRootCause cmd) {
        return mutate(id, version, FlowStep.ROOT_CAUSE, "FLOW_ROOT_CAUSE_SAVE", (flow, actor) -> {
            // Step 1: ตรวจ schema เดียวกับผลของระบบ
            throwIfAny(RootCauseSchema.validate(cmd.analysis()));
            RootCauseState old = flow.rootCause();
            // Step 2: เทียบกับค่าระบบเพื่อกำหนด source (USER_EDITED / USER_ADDED)
            RootCauseAnalysis merged = RootCauseMerger.merge(old == null ? null : old.system(), cmd.analysis());
            RootCauseState state = old == null || old.system() == null || old.system().method() != merged.method()
                    ? new RootCauseState(null, merged, null, "ผู้ใช้กรอกเองทั้งหมด", OffsetDateTime.now(clock))
                    : new RootCauseState(old.system(), merged, old.generator(), old.note(), old.generatedAt());
            return flow.toBuilder().rootCause(state).build();
        });
    }

    /**
     * ขั้นที่ 6: Reset กลับเป็นค่าที่ระบบสร้าง.
     *
     * @param id      รหัส
     * @param version version
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail resetRootCause(String id, long version) {
        return mutate(id, version, FlowStep.ROOT_CAUSE, "FLOW_ROOT_CAUSE_RESET", (flow, actor) -> {
            // Step 1: ต้องมีค่าระบบก่อน
            RootCauseState old = flow.rootCause();
            if (old == null || old.system() == null) {
                throw new DomainValidationException("rootCause", "ยังไม่มีค่าที่ระบบสร้าง กรุณากด \"สร้างอัตโนมัติ\" ก่อน");
            }
            return flow.toBuilder().rootCause(new RootCauseState(old.system(), old.system(), old.generator(), old.note(),
                    old.generatedAt())).build();
        }, true);
    }

    /**
     * ขั้นที่ 7: ยืนยันสาเหตุ แยก Occurrence / Escape.
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveCauses(String id, long version, FlowCommands.Causes cmd) {
        return mutate(id, version, FlowStep.CAUSES, "FLOW_CAUSES", (flow, actor) -> {
            // Step 1: ตรวจว่ามีอย่างละ 1 และข้อความครบ
            List<ConfirmedCause> causes = cmd.causes() == null ? List.of() : cmd.causes().stream()
                    .map(c -> new ConfirmedCause(c.id(), c.text() == null ? null : c.text().trim(), c.kind(), c.rootCauseItemId()))
                    .toList();
            throwIfAny(FlowValidator.causes(causes));
            // Step 2: ตัดการอ้างอิงสาเหตุที่ถูกลบออกจากมาตรการ
            Set<String> ids = causes.stream().map(ConfirmedCause::id).collect(Collectors.toSet());
            List<FlowAction> actions = flow.actions().stream()
                    .map(a -> new FlowAction(a.id(), a.title(), a.details(), a.ownerId(), a.dueDate(),
                            a.causeIds().stream().filter(ids::contains).toList()))
                    .toList();
            return flow.toBuilder().causes(causes).actions(actions).build();
        });
    }

    /**
     * ขั้นที่ 8: บันทึกมาตรการ; เมื่อ confirm = true ตรวจครบทุกข้อและสร้าง Action Proposal Summary.
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveActions(String id, long version, FlowCommands.Actions cmd) {
        return mutate(id, version, FlowStep.ACTIONS, "FLOW_ACTIONS", (flow, actor) -> {
            // Step 1: ตรวจมาตรการทุกรายการ (ผู้รับผิดชอบ กำหนดเสร็จ รายละเอียด สาเหตุ)
            List<FlowAction> actions = cmd.actions() == null ? List.of() : cmd.actions().stream()
                    .map(a -> new FlowAction(a.id(), trimOrNull(a.title()), trimOrNull(a.details()), a.ownerId(), a.dueDate(),
                            a.causeIds()))
                    .toList();
            throwIfAny(FlowValidator.actions(actions, flow.causes(), activeUserIds(), LocalDate.now(clock)));
            if (!cmd.confirm()) {
                throw new DomainValidationException("confirm", "กรุณายืนยันชุดมาตรการ");
            }
            return flow.toBuilder().actions(actions).actionsConfirmed(true).build();
        });
    }

    /**
     * ขั้นที่ 9: บันทึกผลตรวจประสิทธิผล.
     *
     * @param id      รหัส
     * @param version version
     * @param cmd     คำสั่ง
     * @return รายละเอียดล่าสุด
     */
    public FlowDetail saveEffectiveness(String id, long version, FlowCommands.Effectiveness cmd) {
        return mutate(id, version, FlowStep.EFFECTIVENESS, "FLOW_EFFECTIVENESS", (flow, actor) -> {
            // Step 1: ตรวจตัวชี้วัด วันที่ และสรุปผล
            EffectivenessResult r = cmd.result() == null ? null
                    : new EffectivenessResult(cmd.result().measures(), cmd.result().checkedOn(), trimOrNull(cmd.result().conclusion()));
            throwIfAny(FlowValidator.effectiveness(r, LocalDate.now(clock)));
            return flow.toBuilder().effectiveness(r).build();
        });
    }

    // ------------------------------------------------------------------------------------------------
    // ภายใน
    // ------------------------------------------------------------------------------------------------

    /** การเปลี่ยนแปลงที่ได้รับ flow ปัจจุบันและผู้กระทำ */
    @FunctionalInterface
    private interface Change {
        CarFlow apply(CarFlow flow, User actor);
    }

    private FlowDetail mutate(String id, long version, FlowStep step, String action, Change change) {
        return mutate(id, version, step, action, change, false);
    }

    /**
     * แม่แบบของทุกการแก้ไข.
     *
     * @param id          รหัส
     * @param version     version ที่ผู้ใช้เห็น
     * @param step        ขั้นที่บันทึก
     * @param action      ชื่อการกระทำใน AuditLog
     * @param change      การเปลี่ยนแปลง (ตรวจข้อมูลภายใน)
     * @param draftOnly   true = เปลี่ยนข้อมูลของขั้นแต่ยังไม่ถือว่าขั้นนั้นผ่าน (เช่น สร้าง/Reset สาเหตุ)
     * @return รายละเอียดล่าสุด
     */
    private FlowDetail mutate(String id, long version, FlowStep step, String action, Change change, boolean draftOnly) {
        // Step 1: ผู้กระทำ ข้อมูล สิทธิ์ และ version
        User actor = requireActor();
        CarFlow flow = load(id);
        requireEdit(actor, flow.scope());
        if (flow.version() != version) {
            throw new VersionConflictException(version, flow.version());
        }
        // Step 2: ต้องผ่านขั้นก่อนหน้าแล้ว
        throwIfAny(FlowValidator.reachable(flow, step));
        // Step 3: ใช้การเปลี่ยนแปลง แล้วกำหนดขั้นที่ผ่าน
        CarFlow changed = change.apply(flow, actor);
        int completed;
        if (draftOnly) {
            completed = Math.min(flow.completedStep(), step.number() - 1);
        } else if (changed.equals(flow)) {
            completed = Math.max(flow.completedStep(), step.number());
        } else {
            completed = step.number();
        }
        CarFlow next = changed.toBuilder().completedStep(completed).updatedAt(OffsetDateTime.now(clock)).build();
        // Step 4: บันทึกและเขียน AuditLog
        CarFlow saved = flows.updateFlow(next, version);
        log(actor, saved, action, "ขั้นที่ " + step.number() + " " + step.thaiLabel());
        return detail(saved, actor);
    }

    private FlowDetail detail(CarFlow flow, User actor) {
        // Step 1: ผลขั้นที่ 4 คำนวณสดเสมอ (ไม่เก็บซ้ำ)
        FlowAnalysis analysis = flow.groups().isEmpty() ? null : FlowAnalyzer.analyze(flow);
        // Step 2: Action Proposal Summary
        ActionProposal proposal = flow.actions().isEmpty() ? null : proposal(flow, analysis);
        return new FlowDetail(flow, analysis, proposal, true, llmGenerator != null);
    }

    private ActionProposal proposal(CarFlow flow, FlowAnalysis analysis) {
        // Step 1: รวมชื่อและคะแนนของหมวดที่เลือกตามลำดับ
        List<String> selectedIds = flow.selection() == null ? List.of() : flow.selection().groupIds();
        List<CategoryScore> selectedScores = analysis == null ? List.of() : analysis.scores().stream()
                .filter(s -> selectedIds.contains(s.groupId())).toList();
        String selectedNames = selectedIds.stream().map(flow::group).filter(Objects::nonNull)
                .map(ProblemGroup::name).collect(Collectors.joining(" → "));
        int selectedFrequency = selectedScores.stream().mapToInt(CategoryScore::frequency).sum();
        double selectedScore = selectedScores.stream().mapToDouble(CategoryScore::score).sum();
        // Step 2: สาเหตุและมาตรการพร้อมชื่อผู้รับผิดชอบ
        Map<String, String> names = settings.load().getUsers().stream().collect(Collectors.toMap(User::id, User::name, (a, b) -> a));
        Map<String, String> causeText = flow.causes().stream().collect(Collectors.toMap(ConfirmedCause::id, ConfirmedCause::text, (a, b) -> a));
        List<ProposalCause> causes = flow.causes().stream().map(c -> new ProposalCause(c.id(), c.text(), c.kind())).toList();
        List<ProposalAction> actions = flow.actions().stream()
                .map(a -> new ProposalAction(a.id(), a.title(), a.details(), names.getOrDefault(a.ownerId(), a.ownerId()), a.dueDate(),
                        a.causeIds().stream().map(causeText::get).filter(Objects::nonNull).toList()))
                .toList();
        LocalDate last = flow.actions().stream().map(FlowAction::dueDate).filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
        return new ActionProposal(selectedNames.isEmpty() ? null : selectedNames, selectedFrequency,
                selectedScore, causes, actions, last);
    }

    private RootCauseRequest rootCauseRequest(CarFlow flow, car.domain.flow.rootcause.RootCauseMethodType method) {
        // Step 1: รวมหมวดและปัญหาตามลำดับที่ผู้ใช้เลือก
        List<ProblemGroup> groups = flow.selection() == null ? List.of() : flow.selection().groupIds().stream()
                .map(flow::group).filter(Objects::nonNull).toList();
        if (groups.isEmpty()) {
            throw new DomainValidationException("selection", "กรุณาเลือกหมวดปัญหาในขั้นที่ 5 ก่อน");
        }
        Map<String, FlowProblem> byId = flow.problems().stream().collect(Collectors.toMap(FlowProblem::id, p -> p, (a, b) -> a));
        List<String> descriptions = groups.stream().flatMap(g -> g.problemIds().stream()).map(byId::get).filter(Objects::nonNull)
                .map(p -> p.name() + (p.description() == null || p.description().isBlank() ? "" : ": " + p.description()))
                .toList();
        // Step 2: สาเหตุที่ยืนยันแล้วจาก CAR ก่อนหน้าในหมวดเดียวกัน
        String category = groups.stream().map(ProblemGroup::name).collect(Collectors.joining(" / "));
        List<PastCause> past = groups.stream().flatMap(g -> pastCauses(flow.id(), g.name()).stream()).toList();
        return new RootCauseRequest(method, category, descriptions, past);
    }

    /**
     * สาเหตุที่ยืนยันแล้วจาก CAR Flow อื่นและ CAR เดิมที่หมวดปัญหาคล้ายกัน เรียงตามจำนวนครั้งมาก→น้อย.
     *
     * @param excludeFlowId CAR Flow ปัจจุบัน
     * @param category      ชื่อหมวด
     * @return สาเหตุในอดีต
     */
    List<PastCause> pastCauses(String excludeFlowId, String category) {
        Map<String, String> display = new LinkedHashMap<>();
        Map<String, Integer> counts = new HashMap<>();
        // Step 1: จาก CAR Flow อื่นที่ยืนยันสาเหตุแล้ว
        for (CarFlow f : flows.findAllFlows()) {
            if (f.id().equals(excludeFlowId) || f.completedStep() < FlowStep.CAUSES.number() || f.selection() == null) {
                continue;
            }
            boolean matches = f.selection().groupIds().stream().map(f::group).filter(Objects::nonNull)
                    .anyMatch(g -> TextSimilarity.similarity(g.name(), category) >= PAST_CATEGORY_THRESHOLD);
            if (matches) {
                f.causes().forEach(c -> count(display, counts, c.text()));
            }
        }
        // Step 2: จาก CAR เดิม (หมวดของปัญหาที่ถูกเลือก → สาเหตุที่ CONFIRMED ในรอบเดียวกัน)
        for (Car c : cars.findAll()) {
            for (AnalysisRound r : c.getRounds()) {
                Set<String> selected = r.latestSelection().map(s -> new HashSet<>(s.selectedCandidateIds())).orElse(new HashSet<>());
                boolean matches = r.getProblemCandidates().stream().filter(pc -> selected.contains(pc.id()))
                        .map(ProblemCandidate::category)
                        .anyMatch(cat -> TextSimilarity.similarity(cat, category) >= PAST_CATEGORY_THRESHOLD);
                if (matches) {
                    r.getCauses().stream().filter(x -> x.getStatus() == CauseStatus.CONFIRMED)
                            .forEach(x -> count(display, counts, x.getDescription()));
                }
            }
        }
        // Step 3: เรียงตามจำนวนครั้ง
        return display.entrySet().stream()
                .map(e -> new PastCause(e.getValue(), category, counts.get(e.getKey())))
                .sorted(Comparator.comparingInt(PastCause::count).reversed())
                .toList();
    }

    private static void count(Map<String, String> display, Map<String, Integer> counts, String text) {
        String key = TextSimilarity.normalize(text);
        if (!key.isEmpty()) {
            display.putIfAbsent(key, text.trim());
            counts.merge(key, 1, Integer::sum);
        }
    }

    private List<FlowProblem> problemsInScope(FlowScope scope, User actor) {
        // Step 1: กรองตามขอบเขตและสิทธิ์เห็นโครงการ
        Set<String> ids = new HashSet<>();
        return problemRecords.findAllProblemRecords().stream()
                .filter(scope::includes)
                .filter(r -> FlowAccessPolicy.canSeeProject(actor, r.projectCode()))
                .map(FlowProblem::of)
                .map(problem -> {
                    String id = problem.id();
                    // รายงานซ้ำยังเป็นคนละแถวได้; เปลี่ยนเฉพาะรหัสภายในที่ว่าง ยาวเกิน หรือซ้ำ
                    if (id == null || id.isBlank() || id.length() > 50 || !ids.add(id)) {
                        do {
                            id = Ids.next("p");
                        } while (!ids.add(id));
                        return new FlowProblem(id, problem.name(), problem.category(), problem.projectCode(),
                                problem.projectId(), problem.description(), problem.frequency(), problem.weight());
                    }
                    return problem;
                })
                .toList();
    }

    private void validateScope(FlowCommands.Scope cmd) {
        // Step 1: ชื่อ เทคนิค และขอบเขต
        List<FieldError> errors = new ArrayList<>(FlowValidator.scope(cmd.title(), cmd.technique()));
        if (cmd.scope() == null) {
            errors.add(new FieldError("scope", "กรุณากำหนดขอบเขต"));
        } else {
            errors.addAll(cmd.scope().validate(projectCodes()));
        }
        throwIfAny(errors);
    }

    private static double defaultWeight(CarFlow flow, ProblemGroup g) {
        // Step 1: ค่าเฉลี่ยน้ำหนักของปัญหาในหมวด ปัดเป็นจำนวนเต็ม 1–10
        double avg = flow.problems().stream().filter(p -> g.problemIds().contains(p.id()))
                .mapToDouble(p -> p.weight().doubleValue()).average().orElse(FlowAnalyzer.DEFAULT_WEIGHT);
        return Math.max(1, Math.min(10, Math.round(avg)));
    }

    private String nextCode(OffsetDateTime now) {
        // Step 1: CAR-ปี-ลำดับ (ลำดับถัดจากค่าสูงสุดของปีเดียวกัน รองรับรหัส FLOW- เดิมด้วย)
        String year = String.valueOf(now.getYear());
        String carPrefix = "CAR-" + year + "-";
        String legacyPrefix = "FLOW-" + year + "-";
        int max = flows.findAllFlows().stream().map(CarFlow::code)
                .filter(c -> c != null && (c.startsWith(carPrefix) || c.startsWith(legacyPrefix)))
                .mapToInt(c -> {
                    String suffix = c.startsWith(carPrefix) ? c.substring(carPrefix.length()) : c.substring(legacyPrefix.length());
                    try {
                        return Integer.parseInt(suffix);
                    } catch (NumberFormatException e) {
                        return 0;
                    }
                }).max().orElse(0);
        return carPrefix + String.format("%04d", max + 1);
    }

    private List<String> projectCodes() {
        return settings.load().getProjects().stream().filter(Project::active).map(Project::code).toList();
    }

    private Set<String> activeUserIds() {
        Settings s = settings.load();
        return s.getUsers().stream().filter(User::active).map(User::id).collect(Collectors.toSet());
    }

    /**
     * คำอธิบายขอบเขตภาษาไทย.
     *
     * @param scope ขอบเขต
     * @return คำอธิบาย
     */
    static String scopeLabel(FlowScope scope) {
        if (scope == null || scope.mode() == null) {
            return "-";
        }
        return scope.mode() == ScopeMode.DATE_RANGE ? "ช่วงวันที่ " + scope.from() + " ถึง " + scope.to()
                : "โครงการ " + String.join(", ", scope.projectCodes());
    }

    private CarFlow load(String id) {
        return flows.findFlow(id).orElseThrow(() -> new NotFoundException("ไม่พบ CAR Flow รหัส " + id));
    }

    private User requireActor() {
        return currentUser.currentUser().orElseGet(() -> settings.load().getUsers().stream()
                .filter(User::active)
                .findFirst()
                .orElseGet(() -> new User("u-system", "System", "system@local",
                        Set.of(car.domain.model.Role.ADMIN), "System", true, Set.of())));
    }

    private static void requireEdit(User actor, FlowScope scope) {
        // ปลดล็อกสิทธิ์ผู้ใช้ใน CAR Flow: อนุญาตให้สร้างและแก้ไขได้ทุกขั้นโดยไม่จำกัดบทบาท
    }

    private static void throwIfAny(List<FieldError> errors) {
        if (!errors.isEmpty()) {
            throw new DomainValidationException(errors);
        }
    }

    private void log(User actor, CarFlow flow, String action, String detail) {
        audit.append(new AuditEntry(Ids.next("aud"), OffsetDateTime.now(clock), actor.id(), actor.name(), currentUser.channel(),
                currentUser.onBehalfOf().orElse(null), flow.id(), flow.code(), action, detail));
    }

    private static FlowProblem trim(FlowProblem p) {
        return new FlowProblem(trimOrNull(p.id()), trimOrNull(p.name()), trimOrNull(p.category()), p.projectCode(),
                p.projectId(), trimOrNull(p.description()), p.frequency(), p.weight(), p.metricValue(),
                trimOrNull(p.sourceFileName()), trimOrNull(p.sourceSheetName()));
    }

    private static String trimOrNull(String s) {
        return s == null ? null : s.trim();
    }
}
