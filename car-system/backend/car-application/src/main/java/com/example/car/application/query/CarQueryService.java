package com.example.car.application.query;

import com.example.car.application.port.AuditLogRepository;
import com.example.car.application.port.CarRepository;
import com.example.car.application.port.CurrentUserService;
import com.example.car.application.port.SettingsRepository;
import com.example.car.application.query.Views.*;
import com.example.car.application.service.AnalysisMethodService;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.application.support.Page;
import com.example.car.domain.calc.CostSummary;
import com.example.car.domain.calc.ParetoCalculator;
import com.example.car.domain.error.NotFoundException;
import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CauseStatus;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.EffectivenessCheck;
import com.example.car.domain.model.OrganizationalFocus;
import com.example.car.domain.model.Priority;
import com.example.car.domain.model.ProblemCandidate;
import com.example.car.domain.model.ProblemSelection;
import com.example.car.domain.model.SelectionStatus;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.User;
import com.example.car.domain.model.Verdict;
import com.example.car.domain.rules.CarRules;
import com.example.car.domain.rules.CarStateMachine;
import com.example.car.domain.rules.RuleContext;
import com.example.car.domain.rules.RuleResult;
import com.example.car.domain.rules.TransitionKind;
import com.example.car.domain.rules.TransitionRequest;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Query service: รายการ/ค้นหา/สรุป Dashboard/คิวอนุมัติ/งานของฉัน/รายงาน (อ่านอย่างเดียว ไม่มีการแก้ไข).
 */
public class CarQueryService {

    private final CarRepository cars;
    private final SettingsRepository settingsRepo;
    private final AuditLogRepository audit;
    private final CurrentUserService currentUser;
    private final AnalysisMethodService analysis;
    private final Clock clock;

    /**
     * สร้าง service.
     *
     * @param cars         repository ของ CAR
     * @param settingsRepo repository ของการตั้งค่า
     * @param audit        repository ของ AuditLog
     * @param currentUser  บริการผู้กระทำ
     * @param analysis     บริการคำนวณผลวิเคราะห์
     * @param clock        นาฬิกา
     */
    public CarQueryService(CarRepository cars, SettingsRepository settingsRepo, AuditLogRepository audit,
                           CurrentUserService currentUser, AnalysisMethodService analysis, Clock clock) {
        this.cars = cars;
        this.settingsRepo = settingsRepo;
        this.audit = audit;
        this.currentUser = currentUser;
        this.analysis = analysis;
        this.clock = clock;
    }

    // ------------------------------------------------------------------------------------------------
    // รายการ CAR
    // ------------------------------------------------------------------------------------------------

    /**
     * ค้นหา/กรอง/เรียง/แบ่งหน้ารายการ CAR ฝั่ง server.
     *
     * @param q เงื่อนไข
     * @return หน้าผลลัพธ์
     */
    public Page<CarListItem> list(CarListQuery q) {
        RuleContext ctx = ctx();
        // Step 1: แปลงทุก CAR เป็นแถวรายการ
        List<CarListItem> items = cars.findAll().stream().map(c -> toListItem(c, ctx)).toList();
        // Step 2: กรองตามเงื่อนไข
        String term = q.q() == null ? "" : q.q().trim().toLowerCase(Locale.ROOT);
        Map<String, Car> byId = cars.findAll().stream().collect(Collectors.toMap(Car::getId, Function.identity()));
        List<CarListItem> filtered = items.stream()
                .filter(i -> term.isEmpty() || matches(byId.get(i.id()), i, term))
                .filter(i -> q.status() == null || i.status() == q.status())
                .filter(i -> isBlank(q.team()) || q.team().equals(i.team()))
                .filter(i -> isBlank(q.process()) || q.process().equals(i.process()))
                .filter(i -> q.priority() == null || i.priority() == q.priority())
                .filter(i -> isBlank(q.ownerId()) || q.ownerId().equals(i.ownerId()))
                .filter(i -> q.overdue() == null || !q.overdue() || i.overdueActions() > 0)
                .filter(i -> q.carLevel() == null || i.carLevel() == q.carLevel())
                .filter(i -> isBlank(q.projectCode()) || q.projectCode().equals(i.projectCode()))
                .filter(i -> isBlank(q.focusId()) || q.focusId().equals(i.focusId()))
                .sorted(sorter(q.sort()))
                .toList();
        // Step 3: แบ่งหน้า
        return Page.of(filtered, q.page(), q.size() <= 0 ? 20 : q.size());
    }

    /**
     * ตรวจว่า CAR ตรงคำค้นหรือไม่ (รหัส ชื่อ problem statement โครงการ).
     *
     * @param car  CAR
     * @param i    แถวรายการ
     * @param term คำค้น (ตัวพิมพ์เล็ก)
     * @return true ถ้าตรง
     */
    private static boolean matches(Car car, CarListItem i, String term) {
        String desc = car.getProblemCollection() == null ? "" : Objects.toString(car.getProblemCollection().description(), "");
        return (Objects.toString(i.carCode(), "") + " " + i.carName() + " " + desc + " " + Objects.toString(i.projectName(), "")
                + " " + Objects.toString(i.projectCode(), "")).toLowerCase(Locale.ROOT).contains(term);
    }

    /**
     * ตัวเรียงลำดับตามพารามิเตอร์ sort (นำหน้าด้วย - = มาก→น้อย).
     *
     * @param sort พารามิเตอร์
     * @return ตัวเรียง
     */
    private static Comparator<CarListItem> sorter(String sort) {
        String s = isBlank(sort) ? "-updatedAt" : sort.trim();
        boolean desc = s.startsWith("-");
        String key = desc ? s.substring(1) : s;
        // Step 1: เลือกคีย์ (null อยู่ท้ายเสมอ)
        Comparator<CarListItem> c = switch (key) {
            case "score" -> Comparator.comparing(CarListItem::priorityScore, Comparator.nullsFirst(Comparator.naturalOrder()));
            case "carCode" -> Comparator.comparing(CarListItem::carCode, Comparator.nullsFirst(Comparator.naturalOrder()));
            case "carName" -> Comparator.comparing(CarListItem::carName, Comparator.nullsFirst(Comparator.naturalOrder()));
            case "createdAt" -> Comparator.comparing(CarListItem::createdAt);
            case "priority" -> Comparator.comparing(CarListItem::priority);
            case "status" -> Comparator.comparing(CarListItem::status);
            case "dueDate" -> Comparator.comparing(CarListItem::nextDueDate, Comparator.nullsFirst(Comparator.reverseOrder())).reversed();
            default -> Comparator.comparing(CarListItem::updatedAt);
        };
        // Step 2: ทิศทาง และเรียงรองด้วย CAR Code
        return (desc ? c.reversed() : c).thenComparing(CarListItem::carCode, Comparator.nullsLast(Comparator.naturalOrder()));
    }

    /**
     * แปลง CAR เป็นแถวรายการ.
     *
     * @param c   CAR
     * @param ctx บริบท
     * @return แถวรายการ
     */
    CarListItem toListItem(Car c, RuleContext ctx) {
        // Step 1: นับ action ค้าง/เกินกำหนด
        LocalDate today = ctx.today();
        List<CorrectiveAction> open = c.currentRound().activeActions().stream().filter(CarQueryService::isOpenAction).toList();
        int overdue = (int) open.stream().filter(a -> isOverdue(c, a, today)).count();
        LocalDate next = c.getStatus().isOpen() ? open.stream().map(CorrectiveAction::getDueDate).filter(Objects::nonNull)
                .min(Comparator.naturalOrder()).orElse(null) : null;
        // Step 2: ชื่ออ้างอิง
        String focusId = c.getProblemCollection() == null ? null : c.getProblemCollection().organizationalFocusId();
        String focusName = ctx.settings().getOrganizationalFocus().stream().filter(f -> f.id().equals(focusId))
                .map(OrganizationalFocus::name).findFirst().orElse(null);
        return new CarListItem(c.getId(), c.getCarCode(), c.getCarName(), c.getCarLevel(), c.getProjectCode(),
                c.getProjectName(), focusId, focusName, c.getCarOwnerId(), ctx.userName(c.getCarOwnerId()), c.getTeam(),
                c.getProcess(), c.getPriority(), c.getPriorityScore() == null ? null : c.getPriorityScore().score(),
                c.getStatus(), c.getPreviousStatus(), c.isRecurring(), c.getStatus().isOpen() ? open.size() : 0,
                overdue, next, c.currentRound().getNumber(), c.getCreatedAt(), c.getUpdatedAt(), c.getVersion());
    }

    // ------------------------------------------------------------------------------------------------
    // รายละเอียด CAR
    // ------------------------------------------------------------------------------------------------

    /**
     * หา CAR ตามรหัส.
     *
     * @param id รหัส
     * @return CAR
     */
    public Car get(String id) {
        return cars.findById(id).orElseThrow(() -> new NotFoundException(
                "ไม่พบ CAR รหัส " + id + " อาจถูกลบหรือรีเซ็ตข้อมูลแล้ว กรุณากลับไปหน้ารายการ CAR"));
    }

    /**
     * รายละเอียด CAR พร้อมข้อมูลที่คำนวณที่ backend (Pareto, ผลวิเคราะห์, ตัวเลือกการย้ายสถานะ ฯลฯ).
     *
     * @param id รหัส CAR
     * @return รายละเอียด
     */
    public CarDetailView detail(String id) {
        Car car = get(id);
        RuleContext ctx = ctx();
        Settings s = ctx.settings();
        AnalysisRound round = car.currentRound();
        // Step 1: ผลวิเคราะห์ทุกรอบ (เก็บประวัติรอบเดิมให้ดูได้)
        Map<Integer, List<AnalysisMethodService.AnalysisView>> analyses = new TreeMap<>();
        for (AnalysisRound r : car.getRounds()) {
            analyses.put(r.getNumber(), r.getAnalyses().stream().map(a -> analysis.evaluate(a, s)).toList());
        }
        // Step 2: การคัดเลือกปัญหา
        ProblemSelection sel = round.latestSelection().orElse(null);
        List<String> selWarnings = CarRules.selectionWarnings(car, sel,
                sel != null && sel.approvedBy() != null ? sel.approvedBy()
                        : ctx.actor() != null && ctx.actor().isReviewer() ? ctx.actor().id() : null);
        String draft = CarWorkflowService.draftDecisionSummary(car, sel == null ? List.of() : sel.selectedCandidateIds());
        // Step 3: ผลตรวจหลักฐานของแต่ละสาเหตุ (ให้ UI แสดง checklist โดยไม่เขียนกติกาซ้ำ)
        Map<String, RuleResult> causeChecks = new LinkedHashMap<>();
        for (Cause c : round.getCauses()) {
            causeChecks.put(c.getId(), ctx.actor() == null || !ctx.actor().isReviewer()
                    ? CarRules.causeEvidenceCheck(car, c, ctx) : CarRules.canConfirmCause(car, c, ctx.actor(), ctx));
        }
        LocalDate followEnd = car.getClosedAt() == null ? null : car.getClosedAt().toLocalDate().plusDays(car.getFollowUpDays());
        return new CarDetailView(car, ParetoCalculator.compute(CarRules.paretoInputs(round)), analyses, transitions(car, ctx),
                alerts(List.of(car), ctx, null), CostSummary.of(car.getCostItems()), selWarnings, draft, causeChecks,
                CarRules.canEditCandidates(car), CarRules.isWithinFollowUp(car, ctx), followEnd);
    }

    /**
     * สถานะปลายทางที่เป็นไปได้ พร้อม allowed และ blockers ของแต่ละปลายทาง.
     *
     * @param id รหัส CAR
     * @return ตัวเลือกการย้ายสถานะ
     */
    public List<TransitionOption> transitions(String id) {
        return transitions(get(id), ctx());
    }

    /**
     * คำนวณตัวเลือกการย้ายสถานะ: ถามกติกาด้วยคำขอที่ "มีเหตุผล/วันที่/หลักฐานครบ" เพื่อให้ blockers สะท้อน
     * เฉพาะเงื่อนไขของ CAR (ช่องที่ผู้ใช้ต้องกรอกแสดงผ่าน requiresReason/requiresReviewDate/requiresEvidence).
     *
     * @param car CAR
     * @param ctx บริบท
     * @return ตัวเลือก
     */
    List<TransitionOption> transitions(Car car, RuleContext ctx) {
        List<TransitionOption> out = new ArrayList<>();
        for (CarStatus target : CarStateMachine.allowedTargets(car)) {
            TransitionKind kind = CarStateMachine.kindOf(car.getStatus(), target);
            // Step 1: สร้างคำขอสมมติที่กรอกครบ เพื่อให้ได้ blockers ของเงื่อนไข CAR
            boolean needsEvidence = kind == TransitionKind.REOPEN;
            TransitionRequest probe = new TransitionRequest(target, "probe", ctx.today().plusDays(1),
                    needsEvidence ? List.of(new com.example.car.domain.model.Evidence("probe", "probe", null, null, null, null, null)) : List.of());
            RuleResult r = CarRules.canTransition(car, probe, ctx);
            // Step 2: ป้ายและสิ่งที่จะเกิดขึ้น
            out.add(new TransitionOption(target, label(kind, target), kind, r.allowed(), r.blockers(), r.warnings(),
                    CarStateMachine.requiresReason(kind), kind == TransitionKind.HOLD, needsEvidence,
                    consequence(car, kind, target)));
        }
        return out;
    }

    /**
     * ชื่อปุ่มย้ายสถานะ.
     *
     * @param kind   ชนิด
     * @param target ปลายทาง
     * @return ข้อความ
     */
    private static String label(TransitionKind kind, CarStatus target) {
        return switch (kind) {
            case REJECT -> "ไม่รับดำเนินการ (Reject)";
            case HOLD -> "พักไว้ (On Hold)";
            case RESUME -> "กลับมาดำเนินการต่อ";
            case REOPEN -> "เปิดใหม่ (Reopen)";
            case REANALYZE -> "ตรวจไม่ผ่าน: กลับไปวิเคราะห์ใหม่";
            case REPLAN -> "ตรวจไม่ผ่าน: วางแผนมาตรการใหม่";
            case FORWARD -> switch (target) {
                case SUBMITTED -> "ส่ง CAR";
                case TRIAGED -> "คัดกรองแล้ว (Triage)";
                case ANALYZING -> "เริ่มวิเคราะห์";
                case CAUSE_CONFIRMED -> "สรุปสาเหตุที่ยืนยันแล้ว";
                case ACTION_PLANNED -> "ส่งแผนมาตรการ";
                case ACTION_APPROVED -> "อนุมัติมาตรการ";
                case IN_PROGRESS -> "เริ่มดำเนินการ";
                case EFFECTIVENESS_CHECK -> "ส่งตรวจประสิทธิผล";
                case CLOSED -> "ปิด CAR";
                default -> target.thaiLabel();
            };
        };
    }

    /**
     * อธิบายสิ่งที่จะเกิดขึ้นเมื่อยืนยันการย้ายสถานะ (ใช้ใน confirm dialog).
     *
     * @param car    CAR
     * @param kind   ชนิด
     * @param target ปลายทาง
     * @return ข้อความภาษาไทย
     */
    private static String consequence(Car car, TransitionKind kind, CarStatus target) {
        return switch (kind) {
            case REJECT -> "CAR จะเป็นสถานะสิ้นสุด แก้ไขต่อไม่ได้ หากต้องวิเคราะห์ใหม่ต้องสร้าง CAR ใหม่และผูก related CAR";
            case HOLD -> "CAR จะถูกพักไว้ การนับเกินกำหนดของมาตรการหยุดชั่วคราว และจะแสดงในรายงานรายการที่ค้างนาน";
            case RESUME -> "CAR จะกลับไปสถานะ \"" + target.thaiLabel() + "\" ตามเดิม";
            case REOPEN -> "ระบบจะเปิดรอบวิเคราะห์ที่ " + (car.currentRound().getNumber() + 1)
                    + " ในสถานะกำลังวิเคราะห์ โดยเก็บประวัติเดิมครบ และทำเครื่องหมายว่าเกิดซ้ำ";
            case REANALYZE -> "ระบบจะปิดรอบวิเคราะห์ที่ " + car.currentRound().getNumber() + " (เก็บไว้เป็นประวัติ) และเปิดรอบที่ "
                    + (car.currentRound().getNumber() + 1) + " เพื่อวิเคราะห์สาเหตุใหม่";
            case REPLAN -> "มาตรการที่ตรวจไม่ผ่านจะถูกเก็บเป็นประวัติ และต้องเพิ่มมาตรการใหม่ก่อนส่งอนุมัติ";
            case FORWARD -> switch (target) {
                case CLOSED -> "CAR จะเป็นแบบอ่านอย่างเดียว เริ่มช่วงติดตามการเกิดซ้ำ " + car.getFollowUpDays() + " วัน";
                case SUBMITTED -> "CAR จะถูกส่งเข้าคิวคัดเลือกปัญหาและรอผู้อนุมัติ";
                case ANALYZING -> "ตัวเลือกปัญหาจะถูกล็อก หากต้องเปลี่ยนต้องเปิดรอบวิเคราะห์ใหม่";
                case ACTION_APPROVED -> "มาตรการทุกรายการจะถูกบันทึกว่าอนุมัติโดยคุณ";
                case IN_PROGRESS -> "ผู้รับผิดชอบเริ่มดำเนินการได้ และระบบเริ่มแจ้งเตือนวันครบกำหนด";
                default -> "สถานะจะเปลี่ยนเป็น \"" + target.thaiLabel() + "\"";
            };
        };
    }

    /**
     * ค้นหา CAR ที่อาจซ้ำกัน (ความคล้ายของ character bigram — รองรับภาษาไทยที่ไม่เว้นวรรค).
     *
     * @param name        ชื่อ CAR
     * @param description problem statement
     * @param excludeId   รหัส CAR ที่ไม่ต้องนับ
     * @return รายการที่อาจซ้ำ (สูงสุด 5)
     */
    public List<DuplicateCandidate> duplicates(String name, String description, String excludeId) {
        String probe = (Objects.toString(name, "") + " " + Objects.toString(description, "")).trim();
        if (probe.length() < 4) {
            return List.of();
        }
        // Step 1: คำนวณความคล้ายกับทุก CAR
        Set<String> a = bigrams(probe);
        return cars.findAll().stream().filter(c -> !c.getId().equals(excludeId))
                .map(c -> new DuplicateCandidate(c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(),
                        Math.round(jaccard(a, bigrams(c.getCarName() + " " + Objects.toString(
                                c.getProblemCollection() == null ? null : c.getProblemCollection().description(), ""))) * 100) / 100.0))
                // Step 2: กรองเกณฑ์และเรียง
                .filter(d -> d.similarity() >= 0.25)
                .sorted(Comparator.comparingDouble(DuplicateCandidate::similarity).reversed()).limit(5).toList();
    }

    /**
     * ชุด bigram ของข้อความ (ตัดช่องว่าง ตัวพิมพ์เล็ก).
     *
     * @param s ข้อความ
     * @return ชุด bigram
     */
    static Set<String> bigrams(String s) {
        String t = s.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
        Set<String> out = new HashSet<>();
        for (int i = 0; i + 1 < t.length(); i++) {
            out.add(t.substring(i, i + 2));
        }
        return out;
    }

    /**
     * ดัชนี Jaccard.
     *
     * @param a ชุดแรก
     * @param b ชุดที่สอง
     * @return |A ∩ B| / |A ∪ B|
     */
    static double jaccard(Set<String> a, Set<String> b) {
        if (a.isEmpty() || b.isEmpty()) {
            return 0;
        }
        Set<String> inter = new HashSet<>(a);
        inter.retainAll(b);
        Set<String> union = new HashSet<>(a);
        union.addAll(b);
        return inter.size() / (double) union.size();
    }

    // ------------------------------------------------------------------------------------------------
    // การแจ้งเตือน งานของฉัน คิวอนุมัติ
    // ------------------------------------------------------------------------------------------------

    /**
     * การแจ้งเตือน action ใกล้/เกินกำหนด (และ action ของ CAR ที่พักอยู่).
     *
     * @param userId เฉพาะผู้รับผิดชอบคนนี้ (null = ทั้งหมด)
     * @return รายการแจ้งเตือน เรียงตามวันครบกำหนด
     */
    public List<ActionAlert> notifications(String userId) {
        return alerts(cars.findAll(), ctx(), userId);
    }

    /**
     * คำนวณการแจ้งเตือน.
     *
     * @param list   CAR
     * @param ctx    บริบท
     * @param userId กรองผู้รับผิดชอบ (null = ทั้งหมด)
     * @return รายการแจ้งเตือน
     */
    List<ActionAlert> alerts(List<Car> list, RuleContext ctx, String userId) {
        List<ActionAlert> out = new ArrayList<>();
        LocalDate today = ctx.today();
        for (Car c : list) {
            if (!c.getStatus().isOpen()) {
                continue;
            }
            for (CorrectiveAction a : c.currentRound().activeActions()) {
                if (!isOpenAction(a) || a.getDueDate() == null || (userId != null && !userId.equals(a.getOwnerId()))) {
                    continue;
                }
                // Step 1: จำนวนวันที่เหลือ และเกณฑ์แจ้งเตือนตาม priority
                long days = ChronoUnit.DAYS.between(today, a.getDueDate());
                int alertDays = alertDays(ctx.settings(), c.getPriority());
                AlertLevel level = null;
                String msg = null;
                // Step 2: On Hold ไม่นับเกินกำหนด แต่แสดงให้เห็นชัด
                if (c.getStatus() == CarStatus.ON_HOLD) {
                    level = AlertLevel.PAUSED;
                    msg = "CAR พักอยู่ (On Hold) ไม่นับเกินกำหนด — ครบกำหนดเดิม " + a.getDueDate();
                } else if (days < 0) {
                    level = AlertLevel.OVERDUE;
                    msg = "เกินกำหนด " + (-days) + " วัน";
                } else if (days <= alertDays) {
                    level = AlertLevel.DUE_SOON;
                    msg = days == 0 ? "ครบกำหนดวันนี้" : "ใกล้ครบกำหนด อีก " + days + " วัน";
                }
                if (level != null) {
                    out.add(new ActionAlert(c.getId(), c.getCarCode(), c.getCarName(), a.getId(), a.getTitle(), a.getOwnerId(),
                            ctx.userName(a.getOwnerId()), a.getDueDate(), days, level, c.getPriority(), msg));
                }
            }
        }
        out.sort(Comparator.comparing(ActionAlert::dueDate));
        return out;
    }

    /**
     * งานของผู้ใช้ (action ที่มอบหมาย) เรียงตามวันครบกำหนด.
     *
     * @param userId รหัสผู้ใช้ (null = ผู้กระทำปัจจุบัน)
     * @return รายการงาน
     */
    public List<MyActionItem> myActions(String userId) {
        RuleContext ctx = ctx();
        String uid = userId != null ? userId : ctx.actor() == null ? null : ctx.actor().id();
        if (uid == null) {
            return List.of();
        }
        LocalDate today = ctx.today();
        List<MyActionItem> out = new ArrayList<>();
        for (Car c : cars.findAll()) {
            if (!c.getStatus().isOpen()) {
                continue;
            }
            for (CorrectiveAction a : c.currentRound().activeActions()) {
                if (!uid.equals(a.getOwnerId())) {
                    continue;
                }
                // Step 1: คำนวณระดับแจ้งเตือนของแต่ละงาน
                long days = a.getDueDate() == null ? 0 : ChronoUnit.DAYS.between(today, a.getDueDate());
                AlertLevel alert = !isOpenAction(a) ? null : c.getStatus() == CarStatus.ON_HOLD ? AlertLevel.PAUSED
                        : days < 0 ? AlertLevel.OVERDUE : days <= alertDays(ctx.settings(), c.getPriority()) ? AlertLevel.DUE_SOON : null;
                out.add(new MyActionItem(c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(), c.getVersion(), a.getId(),
                        a.getTitle(), a.getStatus(), a.getDueDate(), days, alert,
                        a.getKpi() == null ? null : a.getKpi().metricName(), CarRules.latestVerdict(a)));
            }
        }
        // Step 2: เรียงตามวันครบกำหนด
        out.sort(Comparator.comparing(MyActionItem::dueDate, Comparator.nullsLast(Comparator.naturalOrder())));
        return out;
    }

    /**
     * คิวสิ่งที่รออนุมัติ พร้อมผลตรวจกติกาสำหรับผู้ใช้ปัจจุบัน.
     *
     * @return รายการในคิว
     */
    public List<ApprovalItem> approvals() {
        RuleContext ctx = ctx();
        User actor = ctx.actor();
        List<ApprovalItem> out = new ArrayList<>();
        for (Car c : cars.findAll()) {
            AnalysisRound round = c.currentRound();
            // Step 1: การคัดเลือกปัญหาที่รออนุมัติ
            Optional<ProblemSelection> sel = round.latestSelection();
            if (sel.isPresent() && sel.get().status() != SelectionStatus.APPROVED && CarRules.canEditCandidates(c).allowed()
                    && c.getStatus() != CarStatus.DRAFT) {
                RuleResult check = CarRules.canApproveSelection(c, sel.get(), actor, ctx.today(), ctx);
                out.add(new ApprovalItem("PROBLEM_SELECTION", c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(),
                        c.getVersion(), sel.get().id(), "อนุมัติการคัดเลือกปัญหา (revision " + sel.get().revision() + ")",
                        Objects.toString(sel.get().decisionSummary(), "") + (sel.get().changeNote() == null ? "" : " — " + sel.get().changeNote()),
                        sel.get().updatedAt(), CarRules.requiredApproverRole(c.getCarLevel()).name(), check));
            }
            // Step 2: สาเหตุที่รอยืนยัน
            if (c.getStatus() == CarStatus.ANALYZING) {
                for (Cause cause : round.getCauses()) {
                    if (cause.getStatus() == CauseStatus.PENDING_CONFIRMATION) {
                        out.add(new ApprovalItem("CAUSE_CONFIRMATION", c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(),
                                c.getVersion(), cause.getId(), "ยืนยันสาเหตุ: " + cause.getDescription(),
                                "ผู้วิเคราะห์ " + ctx.userName(cause.getAnalystId()) + ", หลักฐาน " + cause.getEvidence().size()
                                        + " รายการ, วิธี " + cause.getMethodIds().stream().map(m -> ctx.method(m).map(AnalysisMethod::name).orElse(m)).toList(),
                                cause.getRequestedAt(), "REVIEWER", CarRules.canConfirmCause(c, cause, actor, ctx)));
                    }
                }
            }
            // Step 3: แผนมาตรการที่รออนุมัติ
            if (c.getStatus() == CarStatus.ACTION_PLANNED) {
                out.add(new ApprovalItem("ACTION_PLAN", c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(), c.getVersion(),
                        null, "อนุมัติมาตรการ " + round.activeActions().size() + " รายการ",
                        round.activeActions().stream().map(a -> a.getTitle() + " (" + ctx.userName(a.getOwnerId()) + ", " + a.getDueDate() + ")")
                                .collect(Collectors.joining("; ")),
                        lastChange(c, CarStatus.ACTION_PLANNED), "REVIEWER",
                        CarRules.canTransition(c, TransitionRequest.to(CarStatus.ACTION_APPROVED), ctx)));
            }
            // Step 4: ผลตรวจประสิทธิผลที่รอตัดสิน
            if (c.getStatus() == CarStatus.EFFECTIVENESS_CHECK) {
                for (CorrectiveAction a : round.activeActions()) {
                    a.latestCheck().filter(ch -> ch.verdict() == Verdict.PENDING).ifPresent(ch -> out.add(new ApprovalItem(
                            "EFFECTIVENESS", c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(), c.getVersion(), ch.id(),
                            "ผลตรวจประสิทธิผล: " + a.getTitle(),
                            "ค่าที่วัดได้ " + ch.measuredValue() + " (n=" + ch.sampleSize() + ") เกณฑ์ " + kpiText(a)
                                    + " → " + (ch.meetsCriteria() ? "ถึงเกณฑ์" : "ไม่ถึงเกณฑ์"),
                            ch.recordedAt(), "REVIEWER", CarRules.canReviewEffectiveness(c, ch, actor))));
                }
            }
            // Step 5: CAR ที่รอคัดกรอง (ผู้ทบทวนพิจารณา Reject ได้)
            if (c.getStatus() == CarStatus.SUBMITTED || c.getStatus() == CarStatus.TRIAGED) {
                out.add(new ApprovalItem("REJECT", c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(), c.getVersion(), null,
                        "พิจารณาคัดกรอง/ไม่รับดำเนินการ", "สถานะ " + c.getStatus().thaiLabel() + " — Reject ได้เฉพาะสถานะนี้ ต้องระบุเหตุผล",
                        lastChange(c, c.getStatus()), "REVIEWER",
                        CarRules.canTransition(c, new TransitionRequest(CarStatus.REJECTED, "probe", null, List.of()), ctx)));
            }
            // Step 6: CAR ที่ปิดแล้วและพบการเกิดซ้ำในช่วงติดตาม
            if (c.getStatus() == CarStatus.CLOSED && CarRules.isWithinFollowUp(c, ctx)
                    && c.getRecurrenceChecks().stream().anyMatch(r -> r.recurred())) {
                out.add(new ApprovalItem("REOPEN", c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(), c.getVersion(), null,
                        "พิจารณาเปิดใหม่ (Reopen): พบการเกิดซ้ำในช่วงติดตาม",
                        c.getRecurrenceChecks().stream().filter(r -> r.recurred()).map(r -> r.checkDate() + ": " + r.note())
                                .collect(Collectors.joining("; ")),
                        c.getRecurrenceChecks().getLast().recordedAt(), "REVIEWER",
                        CarRules.canTransition(c, new TransitionRequest(CarStatus.ANALYZING, "probe", null,
                                List.of(new com.example.car.domain.model.Evidence("p", "p", null, null, null, null, null))), ctx)));
            }
        }
        out.sort(Comparator.comparing(ApprovalItem::since, Comparator.nullsLast(Comparator.naturalOrder())));
        return out;
    }

    // ------------------------------------------------------------------------------------------------
    // Dashboard และรายงาน
    // ------------------------------------------------------------------------------------------------

    /**
     * สรุป Dashboard.
     *
     * @return Dashboard
     */
    public Dashboard dashboard() {
        RuleContext ctx = ctx();
        List<Car> all = cars.findAll();
        LocalDate today = ctx.today();
        List<Car> open = all.stream().filter(c -> c.getStatus().isOpen()).toList();
        // Step 1: การ์ดสรุป
        int overdueActions = 0;
        int overdueCars = 0;
        int pending = 0;
        for (Car c : open) {
            List<CorrectiveAction> acts = c.currentRound().activeActions().stream().filter(CarQueryService::isOpenAction).toList();
            long od = acts.stream().filter(a -> isOverdue(c, a, today)).count();
            overdueActions += (int) od;
            overdueCars += od > 0 ? 1 : 0;
            pending += acts.size();
        }
        List<OnHoldItem> onHold = onHold();
        int causeTotal = 0;
        int causeConfirmed = 0;
        int effChecked = 0;
        int effPassed = 0;
        for (Car c : all) {
            for (AnalysisRound r : c.getRounds()) {
                for (Cause cause : r.getCauses()) {
                    if (cause.getStatus() != CauseStatus.REJECTED) {
                        causeTotal++;
                        causeConfirmed += cause.getStatus() == CauseStatus.CONFIRMED ? 1 : 0;
                    }
                }
                for (CorrectiveAction a : r.getActions()) {
                    Verdict v = CarRules.latestVerdict(a);
                    if (v == Verdict.PASS || v == Verdict.FAIL) {
                        effChecked++;
                        effPassed += v == Verdict.PASS ? 1 : 0;
                    }
                }
            }
        }
        DashboardCards cards = new DashboardCards(open.size(), overdueCars, overdueActions, pending,
                (int) onHold.stream().filter(OnHoldItem::longHold).count(), percent(causeConfirmed, causeTotal),
                causeConfirmed, causeTotal, percent(effPassed, effChecked), effPassed, effChecked);
        // Step 2: กราฟตามสถานะ/ความสำคัญ/ทีม/กระบวนการ
        List<Bucket> byStatus = new ArrayList<>();
        for (CarStatus st : CarStatus.values()) {
            long n = all.stream().filter(c -> c.getStatus() == st).count();
            if (n > 0) {
                byStatus.add(new Bucket(st.name(), st.thaiLabel(), n));
            }
        }
        List<Bucket> byPriority = new ArrayList<>();
        for (Priority p : Priority.values()) {
            byPriority.add(new Bucket(p.name(), p.thaiLabel(), open.stream().filter(c -> c.getPriority() == p).count()));
        }
        // Step 3: ปัญหาและสาเหตุที่เกิดซ้ำ (หมวดเดียวกันพบในหลาย CAR)
        Map<String, Set<String>> problemCars = new HashMap<>();
        Map<String, Set<String>> causeCars = new HashMap<>();
        for (Car c : all) {
            AnalysisRound r = c.currentRound();
            Set<String> selected = r.latestSelection().map(s -> new HashSet<>(s.selectedCandidateIds())).orElse(new HashSet<>());
            for (ProblemCandidate pc : r.getProblemCandidates()) {
                if (selected.contains(pc.id())) {
                    problemCars.computeIfAbsent(pc.category(), k -> new HashSet<>()).add(c.getId());
                }
            }
            for (AnalysisRound rr : c.getRounds()) {
                for (Cause cause : rr.getCauses()) {
                    if (cause.getStatus() == CauseStatus.CONFIRMED && !isBlank(cause.getCategory())) {
                        causeCars.computeIfAbsent(cause.getCategory(), k -> new HashSet<>()).add(c.getId());
                    }
                }
            }
        }
        // Step 4: ก่อน–หลังของมาตรการ และต้นทุน
        List<BeforeAfter> ba = new ArrayList<>();
        List<CostBar> costs = new ArrayList<>();
        for (Car c : all) {
            for (AnalysisRound r : c.getRounds()) {
                for (CorrectiveAction a : r.getActions()) {
                    Optional<EffectivenessCheck> chk = a.getChecks().stream().filter(x -> x.verdict() != Verdict.PENDING).reduce((x, y) -> y);
                    if (a.getKpi() != null && chk.isPresent()) {
                        ba.add(new BeforeAfter(c.getId(), c.getCarCode(), a.getTitle(), a.getKpi().metricName(), a.getKpi().baseline(),
                                a.getKpi().target(), chk.get().measuredValue(), a.getKpi().comparator(), chk.get().verdict()));
                    }
                }
            }
            CostSummary cs = CostSummary.of(c.getCostItems());
            if (cs.copq() > 0 || cs.actionCost() > 0) {
                costs.add(new CostBar(c.getId(), c.getCarCode(), cs.copq(), cs.actionCost()));
            }
        }
        return new Dashboard(cards, byStatus, byPriority, group(open, Car::getTeam), group(open, Car::getProcess),
                recurring(problemCars), recurring(causeCars), ba, costs, onHold, alerts(all, ctx, null));
    }

    /**
     * รายการ On Hold พร้อมจำนวนวันและธงค้างนาน.
     *
     * @return รายการ On Hold เรียงจากพักนานสุด
     */
    public List<OnHoldItem> onHold() {
        RuleContext ctx = ctx();
        int longDays = ctx.settings().getLongHoldDays();
        return cars.findAll().stream().filter(c -> c.getStatus() == CarStatus.ON_HOLD && c.getHold() != null)
                .map(c -> {
                    long days = ChronoUnit.DAYS.between(c.getHold().since().toLocalDate(), ctx.today());
                    return new OnHoldItem(c.getId(), c.getCarCode(), c.getCarName(), c.getPreviousStatus(), c.getHold().since(), days,
                            c.getHold().reason(), c.getHold().expectedReviewDate(),
                            c.getHold().expectedReviewDate() != null && c.getHold().expectedReviewDate().isBefore(ctx.today()),
                            days >= longDays);
                })
                .sorted(Comparator.comparingLong(OnHoldItem::days).reversed()).toList();
    }

    /**
     * ค้นหาบทเรียนจาก CAR ที่ปิดแล้ว.
     *
     * @param q คำค้น (ค้นในบทเรียน ชื่อ สาเหตุ มาตรการ)
     * @return รายการบทเรียน
     */
    public List<LessonItem> lessons(String q) {
        RuleContext ctx = ctx();
        String term = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        return cars.findAll().stream().filter(c -> c.getClosedAt() != null || c.getStatus() == CarStatus.CLOSED)
                .filter(c -> !isBlank(c.getLessonsLearned()))
                .map(c -> {
                    // Step 1: รวบรวมสาเหตุที่ยืนยันและมาตรการที่ผ่านจากทุกรอบ
                    List<String> causes = c.getRounds().stream().flatMap(r -> r.getCauses().stream())
                            .filter(x -> x.getStatus() == CauseStatus.CONFIRMED).map(Cause::getDescription).toList();
                    List<String> acts = c.getRounds().stream().flatMap(r -> r.getActions().stream())
                            .filter(a -> a.getStatus() == ActionStatus.VERIFIED_PASS).map(CorrectiveAction::getTitle).toList();
                    String focusId = c.getProblemCollection() == null ? null : c.getProblemCollection().organizationalFocusId();
                    String focus = ctx.settings().getOrganizationalFocus().stream().filter(f -> f.id().equals(focusId))
                            .map(OrganizationalFocus::name).findFirst().orElse(null);
                    return new LessonItem(c.getId(), c.getCarCode(), c.getCarName(), c.getClosedAt(), c.getTeam(), c.getProcess(),
                            focus, c.getLessonsLearned(), causes, acts);
                })
                // Step 2: กรองตามคำค้น
                .filter(l -> term.isEmpty() || (l.carCode() + " " + l.carName() + " " + l.lessons() + " " + String.join(" ", l.causes())
                        + " " + String.join(" ", l.actions())).toLowerCase(Locale.ROOT).contains(term))
                .sorted(Comparator.comparing(LessonItem::closedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /**
     * ต้นทุนและความคุ้มค่าของทุก CAR.
     *
     * @return รายการต้นทุนต่อ CAR
     */
    public List<CostView> costs() {
        return cars.findAll().stream().sorted(Comparator.comparing(Car::getCarCode))
                .map(c -> new CostView(c.getId(), c.getCarCode(), c.getCarName(), c.getStatus(), CostSummary.of(c.getCostItems()),
                        c.getCostItems(), CostSummary.FORMULA)).toList();
    }

    /**
     * หลักฐานของ workflow ต่อ CAR: ประวัติสถานะ ผู้อนุมัติ หลักฐาน วิธีวิเคราะห์ ผลตรวจประสิทธิผล และ AuditLog.
     *
     * @param id รหัส CAR
     * @return หลักฐานของ workflow
     */
    public WorkflowEvidence workflowEvidence(String id) {
        Car c = get(id);
        RuleContext ctx = ctx();
        List<ApprovalRecord> approvals = new ArrayList<>();
        Set<String> methods = new java.util.LinkedHashSet<>();
        for (AnalysisRound r : c.getRounds()) {
            // Step 1: การอนุมัติคัดเลือกปัญหาทุก revision
            for (ProblemSelection s : r.getSelectionHistory()) {
                if (s.status() == SelectionStatus.APPROVED) {
                    approvals.add(new ApprovalRecord(s.approvedAt(), "คัดเลือกปัญหา", s.approvedBy(), ctx.userName(s.approvedBy()),
                            r.getNumber(), "อนุมัติ (" + s.approverRole() + ")", s.rationale(), s.warnings()));
                }
            }
            // Step 2: การยืนยันสาเหตุ
            for (Cause cause : r.getCauses()) {
                cause.getMethodIds().forEach(m -> methods.add(ctx.method(m).map(AnalysisMethod::name).orElse(m)));
                if (cause.getStatus() == CauseStatus.CONFIRMED) {
                    approvals.add(new ApprovalRecord(cause.getConfirmedAt(), "ยืนยันสาเหตุ", cause.getConfirmedBy(),
                            ctx.userName(cause.getConfirmedBy()), r.getNumber(), "ยืนยัน", cause.getDescription(), cause.getApprovalWarnings()));
                }
            }
            r.getAnalyses().forEach(a -> methods.add(a.methodId() == null ? a.kind().thaiLabel()
                    : ctx.method(a.methodId()).map(AnalysisMethod::name).orElse(a.kind().thaiLabel())));
            // Step 3: การอนุมัติมาตรการและผลตรวจประสิทธิผล
            for (CorrectiveAction a : r.getActions()) {
                if (a.getApprovedBy() != null) {
                    approvals.add(new ApprovalRecord(a.getApprovedAt(), "อนุมัติมาตรการ", a.getApprovedBy(), ctx.userName(a.getApprovedBy()),
                            r.getNumber(), "อนุมัติ", a.getTitle(), List.of()));
                }
                for (EffectivenessCheck ch : a.getChecks()) {
                    if (ch.verdict() != Verdict.PENDING) {
                        approvals.add(new ApprovalRecord(ch.reviewedAt(), "ผลตรวจประสิทธิผล", ch.reviewedBy(), ctx.userName(ch.reviewedBy()),
                                r.getNumber(), ch.verdict().thaiLabel(), a.getTitle() + ": ค่า " + ch.measuredValue() + " (n=" + ch.sampleSize() + ")",
                                ch.warnings()));
                    }
                }
            }
        }
        // Step 4: Reject/Reopen จากประวัติสถานะ
        c.getStatusHistory().stream().filter(h -> h.to() == CarStatus.REJECTED || h.from() == CarStatus.CLOSED)
                .forEach(h -> approvals.add(new ApprovalRecord(h.at(), h.to() == CarStatus.REJECTED ? "Reject" : "Reopen", h.actorId(),
                        ctx.userName(h.actorId()), h.roundNo(), h.to().thaiLabel(), h.reason(), List.of())));
        approvals.sort(Comparator.comparing(ApprovalRecord::at, Comparator.nullsLast(Comparator.naturalOrder())));
        Map<String, String> names = ctx.settings().getUsers().stream().collect(Collectors.toMap(User::id, User::name, (a, b) -> a));
        return new WorkflowEvidence(c, approvals, List.copyOf(methods), audit.findByCar(id), names);
    }

    /**
     * AuditLog ของ CAR.
     *
     * @param id รหัส CAR
     * @return รายการบันทึก
     */
    public List<com.example.car.domain.model.AuditEntry> audit(String id) {
        get(id);
        return audit.findByCar(id);
    }

    /**
     * CAR ทั้งหมด (สำหรับรายงาน).
     *
     * @return รายการ CAR
     */
    public List<Car> all() {
        return cars.findAll().stream().sorted(Comparator.comparing(Car::getCarCode)).toList();
    }

    // ------------------------------------------------------------------------------------------------
    // ตัวช่วย
    // ------------------------------------------------------------------------------------------------

    /**
     * บริบทกติกาของคำขอปัจจุบัน.
     *
     * @return บริบท
     */
    public RuleContext ctx() {
        return new RuleContext(settingsRepo.load(), OffsetDateTime.now(clock), currentUser.currentUser().orElse(null));
    }

    /**
     * action ที่ยังไม่เสร็จ.
     *
     * @param a action
     * @return true ถ้า PLANNED หรือ IN_PROGRESS
     */
    static boolean isOpenAction(CorrectiveAction a) {
        return a.getStatus() == ActionStatus.PLANNED || a.getStatus() == ActionStatus.IN_PROGRESS;
    }

    /**
     * action เกินกำหนดหรือไม่ (CAR ที่พักอยู่ไม่นับ).
     *
     * @param c     CAR
     * @param a     action
     * @param today วันนี้
     * @return true ถ้าเกินกำหนด
     */
    static boolean isOverdue(Car c, CorrectiveAction a, LocalDate today) {
        return c.getStatus().isOpen() && c.getStatus() != CarStatus.ON_HOLD && isOpenAction(a)
                && a.getDueDate() != null && a.getDueDate().isBefore(today);
    }

    /**
     * จำนวนวันแจ้งเตือนล่วงหน้าตาม priority.
     *
     * @param s การตั้งค่า
     * @param p priority
     * @return จำนวนวัน
     */
    static int alertDays(Settings s, Priority p) {
        Integer d = p == null ? null : s.getAlertDaysByPriority().get(p);
        return d == null ? s.getAlertDaysDefault() : d;
    }

    /**
     * เวลาที่ CAR เข้าสถานะล่าสุด.
     *
     * @param c      CAR
     * @param status สถานะ
     * @return เวลา
     */
    private static OffsetDateTime lastChange(Car c, CarStatus status) {
        return c.getStatusHistory().stream().filter(h -> h.to() == status).map(com.example.car.domain.model.StatusChange::at)
                .reduce((a, b) -> b).orElse(c.getUpdatedAt());
    }

    /**
     * ข้อความเกณฑ์ KPI.
     *
     * @param a action
     * @return ข้อความ
     */
    private static String kpiText(CorrectiveAction a) {
        if (a.getKpi() == null || a.getKpi().comparator() == null) {
            return "-";
        }
        String op = switch (a.getKpi().comparator()) {
            case LTE -> "≤";
            case GTE -> "≥";
            case LT -> "<";
            case GT -> ">";
        };
        return a.getKpi().metricName() + " " + op + " " + a.getKpi().target();
    }

    /**
     * จัดกลุ่มนับจำนวน.
     *
     * @param list CAR
     * @param key  ฟังก์ชันดึงคีย์
     * @return กลุ่มที่เรียงมาก→น้อย
     */
    private static List<Bucket> group(List<Car> list, Function<Car, String> key) {
        Map<String, Long> m = list.stream().collect(Collectors.groupingBy(c -> Objects.toString(key.apply(c), "(ไม่ระบุ)"), Collectors.counting()));
        return m.entrySet().stream().sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .map(e -> new Bucket(e.getKey(), e.getKey(), e.getValue())).toList();
    }

    /**
     * หมวดที่พบในหลาย CAR (ตั้งแต่ 2 ใบ).
     *
     * @param m หมวด → ชุด CAR
     * @return กลุ่มที่เรียงมาก→น้อย
     */
    private static List<Bucket> recurring(Map<String, Set<String>> m) {
        return m.entrySet().stream().filter(e -> e.getValue().size() >= 2)
                .sorted(Comparator.comparingInt((Map.Entry<String, Set<String>> e) -> e.getValue().size()).reversed()
                        .thenComparing(Map.Entry::getKey))
                .limit(10).map(e -> new Bucket(e.getKey(), e.getKey(), e.getValue().size())).toList();
    }

    /**
     * ร้อยละปัดทศนิยม 1 ตำแหน่ง.
     *
     * @param n   ตัวตั้ง
     * @param d   ตัวหาร
     * @return ร้อยละ หรือ null ถ้าตัวหารเป็น 0
     */
    private static Double percent(int n, int d) {
        return d == 0 ? null : Math.round(n * 1000.0 / d) / 10.0;
    }

    /**
     * ตรวจข้อความว่าง.
     *
     * @param s ข้อความ
     * @return true ถ้าว่าง
     */
    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
