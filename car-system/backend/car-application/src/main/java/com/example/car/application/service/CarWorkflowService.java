package com.example.car.application.service;

import com.example.car.application.command.Commands;
import com.example.car.application.port.AuditLogRepository;
import com.example.car.application.port.CarRepository;
import com.example.car.application.port.CurrentUserService;
import com.example.car.application.port.SettingsRepository;
import com.example.car.application.support.Csv;
import com.example.car.application.support.Ids;
import com.example.car.application.support.MutationResult;
import com.example.car.domain.calc.ParetoCalculator;
import com.example.car.domain.calc.ParetoRow;
import com.example.car.domain.error.BusinessRuleException;
import com.example.car.domain.error.DomainValidationException;
import com.example.car.domain.error.FieldError;
import com.example.car.domain.error.NotFoundException;
import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CauseStatus;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.CostItem;
import com.example.car.domain.model.EffectivenessCheck;
import com.example.car.domain.model.Evidence;
import com.example.car.domain.model.HoldInfo;
import com.example.car.domain.model.Metric;
import com.example.car.domain.model.ProblemCandidate;
import com.example.car.domain.model.ProblemCollection;
import com.example.car.domain.model.ProblemSelection;
import com.example.car.domain.model.Project;
import com.example.car.domain.model.RecurrenceCheck;
import com.example.car.domain.model.ReopenRecord;
import com.example.car.domain.model.SelectionStatus;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.StatusChange;
import com.example.car.domain.model.User;
import com.example.car.domain.model.Verdict;
import com.example.car.domain.model.analysis.AnalysisArtifact;
import com.example.car.domain.rules.CarRules;
import com.example.car.domain.rules.CarStateMachine;
import com.example.car.domain.rules.DomainLimits;
import com.example.car.domain.rules.RuleContext;
import com.example.car.domain.rules.RuleResult;
import com.example.car.domain.rules.TransitionKind;
import com.example.car.domain.rules.TransitionRequest;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Workflow Service: จุดเดียวที่ทุกการเปลี่ยนแปลงของ CAR ต้องผ่าน (REST API วันนี้ และ MCP ในอนาคต).
 * <p>ทุกเมธอดทำตามลำดับ: ตรวจผู้กระทำ → ตรวจข้อมูลนำเข้า → เรียก Rules Engine ({@link CarRules})
 * → แก้ไขสำเนา → บันทึกแบบ optimistic concurrency → เขียน AuditLog พร้อมช่องทาง</p>
 */
public class CarWorkflowService {

    private final MutationSupport support;
    private final CarRepository cars;
    private final SettingsRepository settingsRepo;

    /**
     * สร้าง service.
     *
     * @param cars        repository ของ CAR
     * @param settings    repository ของการตั้งค่า
     * @param audit       repository ของ AuditLog
     * @param currentUser บริการผู้กระทำ
     * @param clock       นาฬิกา
     */
    public CarWorkflowService(CarRepository cars, SettingsRepository settings, AuditLogRepository audit,
                              CurrentUserService currentUser, Clock clock) {
        this.support = new MutationSupport(cars, settings, audit, currentUser, clock);
        this.cars = cars;
        this.settingsRepo = settings;
    }

    // =================================================================================================
    // CAR Information
    // =================================================================================================

    /**
     * สร้าง CAR ใหม่ในสถานะร่าง พร้อมรอบวิเคราะห์ที่ 1.
     *
     * @param cmd คำสั่งสร้าง
     * @return CAR ที่สร้างแล้ว
     */
    public MutationResult createCar(Commands.CreateCar cmd) {
        // Step 1: ผู้กระทำและข้อมูลนำเข้า
        User actor = support.requireActor();
        InputValidator.createCar(cmd);
        RuleContext ctx = support.context(actor);
        Settings s = ctx.settings();
        // Step 2: ตรวจข้อมูลอ้างอิง (เจ้าของ โครงการ)
        validateReferences(ctx, cmd.carLevel(), cmd.projectCode(), cmd.carOwnerId(),
                cmd.problemCollection() == null ? null : cmd.problemCollection().organizationalFocusId());
        // Step 3: สร้าง CAR Code (กำหนดเองหรือสร้างตามรูปแบบ) และตรวจไม่ซ้ำ
        String code = isBlank(cmd.carCode()) ? generateCode(s.getCarCodePattern(), ctx.now()) : cmd.carCode().trim();
        if (cars.existsByCode(code, null)) {
            throw new DomainValidationException("carCode", "CAR Code \"" + code + "\" ถูกใช้แล้ว กรุณาใช้รหัสอื่น");
        }
        // Step 4: ประกอบ CAR ใหม่
        Car car = new Car();
        car.setId(Ids.next("car"));
        car.setCarCode(code);
        applyInfo(car, ctx, cmd.carLevel(), cmd.projectCode(), cmd.carName(), cmd.carOwnerId(), cmd.team(),
                cmd.process(), cmd.priority(), cmd.priorityScore(), cmd.relatedCarIds(), cmd.recurring());
        car.setReporterId(actor.id());
        car.setStatus(CarStatus.DRAFT);
        car.setCreatedAt(ctx.now());
        car.setUpdatedAt(ctx.now());
        car.setFollowUpDays(s.getFollowUpDaysDefault());
        car.setProblemCollection(cmd.problemCollection() == null ? ProblemCollection.empty() : cmd.problemCollection());
        AnalysisRound r1 = new AnalysisRound();
        r1.setNumber(1);
        r1.setOpenedAt(ctx.now());
        r1.setOpenReason("รอบวิเคราะห์แรก");
        car.setRounds(List.of(r1));
        // Step 5: บันทึกและเขียน AuditLog
        Car saved = cars.insert(car);
        support.log(actor, saved, "CAR_CREATED", "สร้าง CAR \"" + saved.getCarName() + "\" (ร่าง)");
        return new MutationResult(saved, List.of());
    }

    /**
     * แก้ไข CAR Information.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param cmd     คำสั่ง
     * @return CAR หลังบันทึก
     */
    public MutationResult updateInfo(String carId, long version, Commands.UpdateCarInfo cmd) {
        InputValidator.updateCar(cmd);
        return support.mutate(carId, version, "CAR_UPDATED", sc -> {
            // Step 1: กติกาข้อ 11
            sc.require(CarRules.canModify(sc.car));
            // Step 2: ข้อมูลอ้างอิงและ CAR Code ไม่ซ้ำ
            validateReferences(sc.ctx, cmd.carLevel(), cmd.projectCode(), cmd.carOwnerId(), null);
            String code = cmd.carCode().trim();
            if (cars.existsByCode(code, sc.car.getId())) {
                throw new DomainValidationException("carCode", "CAR Code \"" + code + "\" ถูกใช้แล้ว กรุณาใช้รหัสอื่น");
            }
            // Step 3: เปลี่ยนระดับ CAR หลังอนุมัติคัดเลือกปัญหา ทำให้ต้องอนุมัติใหม่ (บทบาทผู้อนุมัติเปลี่ยน)
            CarLevel oldLevel = sc.car.getCarLevel();
            sc.car.setCarCode(code);
            applyInfo(sc.car, sc.ctx, cmd.carLevel(), cmd.projectCode(), cmd.carName(), cmd.carOwnerId(), cmd.team(),
                    cmd.process(), cmd.priority(), cmd.priorityScore(), cmd.relatedCarIds(), cmd.recurring());
            if (cmd.followUpDays() != null) {
                sc.car.setFollowUpDays(cmd.followUpDays());
            }
            if (oldLevel != cmd.carLevel()) {
                invalidateSelection(sc, "เปลี่ยนระดับ CAR จาก " + oldLevel.thaiLabel() + " เป็น " + cmd.carLevel().thaiLabel());
            }
            return "แก้ไข CAR Information";
        });
    }

    /**
     * แก้ไข Problem Collection Information.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param pc      ข้อมูลใหม่
     * @return CAR หลังบันทึก
     */
    public MutationResult updateProblemCollection(String carId, long version, ProblemCollection pc) {
        // Step 1: ตรวจข้อมูลนำเข้า
        DomainLimits.Checker k = DomainLimits.check().fail(pc == null, "problemCollection", "ไม่มีข้อมูล");
        InputValidator.problemCollection(k, pc);
        k.throwIfInvalid();
        return support.mutate(carId, version, "PROBLEM_COLLECTION_UPDATED", sc -> {
            // Step 2: กติกาข้อ 11 และข้อมูลอ้างอิง
            sc.require(CarRules.canModify(sc.car));
            validateReferences(sc.ctx, sc.car.getCarLevel(), sc.car.getProjectCode(), sc.car.getCarOwnerId(),
                    pc.organizationalFocusId());
            if (pc.dataType() != null && !sc.ctx.settings().getDataTypes().contains(pc.dataType())) {
                throw new DomainValidationException("dataType", "ประเภทข้อมูลต้องเป็นหนึ่งใน " + sc.ctx.settings().getDataTypes());
            }
            // Step 3: บันทึก
            sc.car.setProblemCollection(pc);
            return "แก้ไข Problem Collection Information";
        });
    }

    // =================================================================================================
    // การย้ายสถานะ
    // =================================================================================================

    /**
     * ย้ายสถานะ CAR ตาม state machine โดยตรวจทุกกติกาก่อน และจัดการผลข้างเคียงของแต่ละชนิดการย้าย.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param cmd     คำสั่งย้ายสถานะ
     * @return CAR หลังบันทึก
     */
    public MutationResult transition(String carId, long version, Commands.Transition cmd) {
        // Step 1: ตรวจข้อมูลนำเข้า
        DomainLimits.Checker k = DomainLimits.check()
                .fail(cmd.target() == null, "target", "กรุณาระบุสถานะปลายทาง")
                .maxLength("reason", cmd.reason(), DomainLimits.LONG_TEXT)
                .maxItems("evidence", cmd.evidence(), 20);
        k.throwIfInvalid();
        if (cmd.evidence() != null) {
            cmd.evidence().forEach(e -> InputValidator.evidence("evidence", e));
        }
        return support.mutate(carId, version, "TRANSITION", sc -> {
            Car car = sc.car;
            CarStatus from = car.getStatus();
            List<Evidence> evidence = toEvidence(cmd.evidence(), sc);
            // Step 2: เรียก Rules Engine ก่อนเปลี่ยนแปลงจริงเสมอ
            TransitionRequest req = new TransitionRequest(cmd.target(), trim(cmd.reason()), cmd.expectedReviewDate(), evidence);
            sc.require(CarRules.canTransition(car, req, sc.ctx));
            // Step 3: ผลข้างเคียงตามชนิดการย้าย
            TransitionKind kind = CarStateMachine.kindOf(from, cmd.target());
            switch (kind) {
                case HOLD -> {
                    car.setPreviousStatus(from);
                    car.setHold(new HoldInfo(req.reason(), req.expectedReviewDate(), sc.now(), sc.actor.id()));
                }
                case RESUME -> {
                    car.setHold(null);
                    car.setPreviousStatus(from);
                }
                case REJECT -> car.setRejectReason(req.reason());
                case REOPEN -> {
                    int newRound = car.currentRound().getNumber() + 1;
                    car.getReopenHistory().add(new ReopenRecord(sc.now(), sc.actor.id(), req.reason(), evidence, newRound));
                    car.setRecurring(true);
                    car.setClosedAt(null);
                    openRound(car, sc.now(), "Reopen: " + req.reason(), false);
                }
                case REANALYZE -> {
                    car.currentRound().setClosed(true);
                    car.currentRound().setCloseReason("ตรวจประสิทธิผลไม่ผ่าน: " + req.reason());
                    openRound(car, sc.now(), "ตรวจประสิทธิผลไม่ผ่าน ย้อนกลับไปวิเคราะห์ใหม่: " + req.reason(), false);
                }
                case REPLAN -> car.currentRound().getActions().stream()
                        .filter(a -> CarRules.latestVerdict(a) == Verdict.FAIL)
                        .forEach(a -> a.setStatus(ActionStatus.REPLANNED));
                case FORWARD -> forwardEffects(car, cmd.target(), sc);
            }
            // Step 4: เปลี่ยนสถานะและเก็บประวัติ
            if (kind != TransitionKind.HOLD && kind != TransitionKind.RESUME) {
                car.setPreviousStatus(from);
            }
            car.setStatus(cmd.target());
            car.getStatusHistory().add(new StatusChange(from, cmd.target(), sc.now(), sc.actor.id(), req.reason(),
                    car.currentRound().getNumber()));
            return CarRules.kindLabel(kind) + ": " + from.thaiLabel() + " → " + cmd.target().thaiLabel()
                    + (isBlank(req.reason()) ? "" : " (เหตุผล: " + req.reason() + ")");
        });
    }

    /**
     * ผลข้างเคียงของการเดินหน้าตามเส้นทางหลัก.
     *
     * @param car    CAR
     * @param target ปลายทาง
     * @param sc     ขอบเขตคำสั่ง
     */
    private void forwardEffects(Car car, CarStatus target, MutationSupport.Scope sc) {
        switch (target) {
            case SUBMITTED -> car.setSubmittedAt(sc.now());
            case ACTION_APPROVED -> car.currentRound().activeActions().stream()
                    .filter(a -> a.getApprovedBy() == null)
                    .forEach(a -> {
                        a.setApprovedBy(sc.actor.id());
                        a.setApprovedAt(sc.now());
                    });
            case CLOSED -> {
                car.setClosedAt(sc.now());
                car.currentRound().setClosed(true);
                car.currentRound().setCloseReason("ปิด CAR: ทุกมาตรการผ่านการตรวจประสิทธิผล");
            }
            default -> {
                // ไม่มีผลข้างเคียงเพิ่มเติม
            }
        }
    }

    /**
     * เปิดรอบวิเคราะห์ใหม่ด้วยตนเองในสถานะกำลังวิเคราะห์ (เช่น ต้องการเปลี่ยนตัวเลือกปัญหาหลังล็อก).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param cmd     คำสั่ง
     * @return CAR หลังบันทึก
     */
    public MutationResult openNewRound(String carId, long version, Commands.NewRound cmd) {
        DomainLimits.check().required("reason", cmd.reason(), DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, "ROUND_OPENED", sc -> {
            // Step 1: เปิดได้เฉพาะสถานะกำลังวิเคราะห์
            sc.require(CarRules.canModify(sc.car));
            if (sc.car.getStatus() != CarStatus.ANALYZING) {
                throw new BusinessRuleException("เปิดรอบวิเคราะห์ใหม่ด้วยตนเองได้เฉพาะสถานะ \"กำลังวิเคราะห์\"");
            }
            // Step 2: ปิดรอบเดิม (เก็บประวัติ) แล้วเปิดรอบใหม่
            sc.car.currentRound().setClosed(true);
            sc.car.currentRound().setCloseReason("เปิดรอบใหม่: " + cmd.reason());
            openRound(sc.car, sc.now(), cmd.reason(), cmd.reselectProblems());
            return "เปิดรอบวิเคราะห์ที่ " + sc.car.currentRound().getNumber()
                    + (cmd.reselectProblems() ? " (คัดเลือกปัญหาใหม่)" : "") + ": " + cmd.reason();
        });
    }

    /**
     * เปิดรอบวิเคราะห์ใหม่: คัดลอกตัวเลือกปัญหา และการคัดเลือกที่อนุมัติแล้ว (หรือเปิดให้เลือกใหม่) รอบเดิมเก็บไว้ครบ.
     *
     * @param car      CAR
     * @param now      เวลา
     * @param reason   เหตุผล
     * @param reselect ต้องการคัดเลือกปัญหาใหม่หรือไม่
     */
    private static void openRound(Car car, OffsetDateTime now, String reason, boolean reselect) {
        // Step 1: สร้างรอบใหม่
        AnalysisRound prev = car.currentRound();
        AnalysisRound next = new AnalysisRound();
        next.setNumber(prev.getNumber() + 1);
        next.setOpenedAt(now);
        next.setOpenReason(reason);
        // Step 2: คัดลอกตัวเลือกปัญหา (record เป็น immutable จึงใช้ร่วมได้)
        next.setProblemCandidates(prev.getProblemCandidates());
        // Step 3: การคัดเลือก: ใช้ของเดิมที่อนุมัติแล้ว หรือเปิดให้เลือกใหม่ (รออนุมัติ)
        prev.latestSelection().ifPresent(sel -> next.setSelectionHistory(List.of(reselect
                ? new ProblemSelection(Ids.next("sel"), 1, sel.selectedCandidateIds(), sel.approverRole(), null, null,
                sel.decisionSummary(), sel.rationale(), SelectionStatus.PENDING, now, null, null, List.of(),
                "เปิดรอบใหม่ให้คัดเลือกปัญหาใหม่")
                : sel)));
        List<AnalysisRound> rounds = new ArrayList<>(car.getRounds());
        rounds.add(next);
        car.setRounds(rounds);
    }

    // =================================================================================================
    // หลักฐาน ตัวชี้วัด บทเรียน ต้นทุน การติดตามการเกิดซ้ำ
    // =================================================================================================

    /**
     * แนบหลักฐานระดับ CAR.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param in      หลักฐาน
     * @return CAR หลังบันทึก
     */
    public MutationResult addEvidence(String carId, long version, Commands.EvidenceInput in) {
        InputValidator.evidence("evidence", in);
        return support.mutate(carId, version, "EVIDENCE_ADDED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            limit(sc.car.getEvidence().size(), "evidence");
            Evidence e = toEvidence(List.of(in), sc).getFirst();
            sc.car.getEvidence().add(e);
            return "แนบหลักฐาน \"" + e.title() + "\"";
        });
    }

    /**
     * ลบหลักฐานระดับ CAR.
     *
     * @param carId      รหัส CAR
     * @param version    เวอร์ชัน
     * @param evidenceId รหัสหลักฐาน
     * @return CAR หลังบันทึก
     */
    public MutationResult removeEvidence(String carId, long version, String evidenceId) {
        return support.mutate(carId, version, "EVIDENCE_REMOVED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            Evidence e = sc.car.getEvidence().stream().filter(x -> x.id().equals(evidenceId)).findFirst()
                    .orElseThrow(() -> new NotFoundException("ไม่พบหลักฐานรหัส " + evidenceId));
            sc.car.getEvidence().remove(e);
            return "ลบหลักฐาน \"" + e.title() + "\"";
        });
    }

    /**
     * เพิ่มหรือแก้ตัวชี้วัด.
     *
     * @param carId    รหัส CAR
     * @param version  เวอร์ชัน
     * @param metricId รหัสตัวชี้วัด (null = เพิ่มใหม่)
     * @param in       ข้อมูล
     * @return CAR หลังบันทึก
     */
    public MutationResult saveMetric(String carId, long version, String metricId, Commands.MetricInput in) {
        InputValidator.metric(in);
        return support.mutate(carId, version, "METRIC_SAVED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            String id = metricId == null ? Ids.next("met") : metricId;
            Metric m = new Metric(id, in.name().trim(), in.definition(), in.unit(), in.baseline(), in.target(), in.usl(),
                    in.lsl(), in.ppbRef(), in.adjustmentNote(), in.dataSource());
            replaceOrAdd(sc.car.getMetrics(), m, x -> x.id().equals(id), metricId != null, "ตัวชี้วัด");
            return (metricId == null ? "เพิ่ม" : "แก้ไข") + "ตัวชี้วัด \"" + m.name() + "\"";
        });
    }

    /**
     * ลบตัวชี้วัด.
     *
     * @param carId    รหัส CAR
     * @param version  เวอร์ชัน
     * @param metricId รหัสตัวชี้วัด
     * @return CAR หลังบันทึก
     */
    public MutationResult deleteMetric(String carId, long version, String metricId) {
        return support.mutate(carId, version, "METRIC_DELETED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            if (!sc.car.getMetrics().removeIf(m -> m.id().equals(metricId))) {
                throw new NotFoundException("ไม่พบตัวชี้วัดรหัส " + metricId);
            }
            return "ลบตัวชี้วัด " + metricId;
        });
    }

    /**
     * บันทึกบทเรียน (Lessons Learned).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param lessons บทเรียน
     * @return CAR หลังบันทึก
     */
    public MutationResult updateLessons(String carId, long version, String lessons) {
        DomainLimits.check().maxLength("lessonsLearned", lessons, DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, "LESSONS_UPDATED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            sc.car.setLessonsLearned(trim(lessons));
            return "บันทึกบทเรียน";
        });
    }

    /**
     * แทนที่รายการต้นทุนทั้งหมดของ CAR.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param items   รายการต้นทุน
     * @return CAR หลังบันทึก
     */
    public MutationResult updateCosts(String carId, long version, List<Commands.CostItemInput> items) {
        InputValidator.costs(items);
        return support.mutate(carId, version, "COSTS_UPDATED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            sc.car.setCostItems(items.stream().map(i -> new CostItem(Ids.next("cost"), i.type(), i.label().trim(),
                    i.quantity(), i.unitCost(), i.actionId())).toList());
            return "บันทึกรายการต้นทุน " + items.size() + " รายการ";
        });
    }

    /**
     * บันทึกผลติดตามการเกิดซ้ำ (ทำได้กับ CAR ที่ปิดแล้วภายในช่วงติดตาม).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param in      ผลติดตาม
     * @return CAR หลังบันทึก
     */
    public MutationResult recordRecurrence(String carId, long version, Commands.RecurrenceInput in) {
        DomainLimits.check().fail(in.checkDate() == null, "checkDate", "กรุณาระบุวันที่ตรวจ")
                .maxLength("note", in.note(), DomainLimits.LONG_TEXT).url("evidenceUrl", in.evidenceUrl())
                .throwIfInvalid();
        return support.mutate(carId, version, "RECURRENCE_RECORDED", sc -> {
            // Step 1: ข้อยกเว้นของ CAR ที่ปิดแล้ว (กติกาข้อ 11)
            sc.require(CarRules.canRecordRecurrence(sc.car, sc.ctx));
            // Step 2: บันทึกผล และถ้าเกิดซ้ำให้ทำเครื่องหมาย
            sc.car.getRecurrenceChecks().add(new RecurrenceCheck(Ids.next("rec"), in.checkDate(), in.recurred(),
                    trim(in.note()), trim(in.evidenceUrl()), sc.actor.id(), sc.now()));
            if (in.recurred()) {
                sc.car.setRecurring(true);
                sc.warnings.add("พบการเกิดซ้ำภายในช่วงติดตาม ผู้ทบทวนสามารถ Reopen CAR นี้ได้ (ต้องระบุเหตุผลและหลักฐาน)");
            }
            return "บันทึกผลติดตามการเกิดซ้ำ: " + (in.recurred() ? "พบการเกิดซ้ำ" : "ไม่พบการเกิดซ้ำ");
        });
    }

    // =================================================================================================
    // คัดเลือกปัญหา (กติกาข้อ 13–16)
    // =================================================================================================

    /**
     * เพิ่มหรือแก้ตัวเลือกปัญหา (กติกาข้อ 15).
     *
     * @param carId       รหัส CAR
     * @param version     เวอร์ชัน
     * @param candidateId รหัสตัวเลือก (null = เพิ่มใหม่)
     * @param in          ข้อมูล
     * @return CAR หลังบันทึก
     */
    public MutationResult saveCandidate(String carId, long version, String candidateId, Commands.CandidateInput in) {
        InputValidator.candidate("candidate", in);
        return support.mutate(carId, version, "CANDIDATE_SAVED", sc -> {
            // Step 1: กติกาข้อ 15
            sc.require(CarRules.canEditCandidates(sc.car));
            List<ProblemCandidate> list = sc.car.currentRound().getProblemCandidates();
            limit(list.size(), "problemCandidates");
            // Step 2: เพิ่ม/แก้
            String id = candidateId == null ? Ids.next("pc") : candidateId;
            int no = in.no() != null ? in.no() : list.stream().mapToInt(ProblemCandidate::no).max().orElse(0) + 1;
            ProblemCandidate pc = new ProblemCandidate(id, no, in.category().trim(), trim(in.description()),
                    in.frequency(), in.weight() == null ? 1.0 : in.weight(), trim(in.source()));
            replaceOrAdd(list, pc, x -> x.id().equals(id), candidateId != null, "ตัวเลือกปัญหา");
            // Step 3: การอนุมัติเดิมกลายเป็น "ข้อมูลเปลี่ยนหลังอนุมัติ"
            invalidateSelection(sc, (candidateId == null ? "เพิ่ม" : "แก้ไข") + "ตัวเลือกปัญหา \"" + pc.category() + "\"");
            return (candidateId == null ? "เพิ่ม" : "แก้ไข") + "ตัวเลือกปัญหา \"" + pc.category() + "\" (ความถี่ "
                    + pc.frequency() + ", น้ำหนัก " + pc.weight() + ")";
        });
    }

    /**
     * ลบตัวเลือกปัญหา (กติกาข้อ 15).
     *
     * @param carId       รหัส CAR
     * @param version     เวอร์ชัน
     * @param candidateId รหัสตัวเลือก
     * @return CAR หลังบันทึก
     */
    public MutationResult deleteCandidate(String carId, long version, String candidateId) {
        return support.mutate(carId, version, "CANDIDATE_DELETED", sc -> {
            sc.require(CarRules.canEditCandidates(sc.car));
            List<ProblemCandidate> list = sc.car.currentRound().getProblemCandidates();
            ProblemCandidate pc = list.stream().filter(c -> c.id().equals(candidateId)).findFirst()
                    .orElseThrow(() -> new NotFoundException("ไม่พบตัวเลือกปัญหารหัส " + candidateId));
            list.remove(pc);
            invalidateSelection(sc, "ลบตัวเลือกปัญหา \"" + pc.category() + "\"");
            return "ลบตัวเลือกปัญหา \"" + pc.category() + "\"";
        });
    }

    /**
     * นำเข้าตัวเลือกปัญหาจาก CSV (คอลัมน์: category,frequency,weight,description,source หรือมี no นำหน้า).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param csv     ข้อความ CSV
     * @param replace true = แทนที่ทั้งหมด, false = ต่อท้าย
     * @return CAR หลังบันทึก
     */
    public MutationResult importCandidates(String carId, long version, String csv, boolean replace) {
        // Step 1: ตรวจขนาดและแปลง CSV เป็นตัวเลือก (validate รูปแบบทุกแถว)
        List<Commands.CandidateInput> inputs = parseCandidateCsv(csv);
        return support.mutate(carId, version, "CANDIDATES_IMPORTED", sc -> {
            // Step 2: กติกาข้อ 15
            sc.require(CarRules.canEditCandidates(sc.car));
            List<ProblemCandidate> list = sc.car.currentRound().getProblemCandidates();
            if (replace) {
                list.clear();
            }
            if (list.size() + inputs.size() > DomainLimits.MAX_ITEMS) {
                throw new DomainValidationException("csv", "จำนวนตัวเลือกรวมเกิน " + DomainLimits.MAX_ITEMS + " รายการ");
            }
            // Step 3: เพิ่มรายการ
            int next = list.stream().mapToInt(ProblemCandidate::no).max().orElse(0);
            for (Commands.CandidateInput in : inputs) {
                int no = in.no() != null ? in.no() : ++next;
                next = Math.max(next, no);
                list.add(new ProblemCandidate(Ids.next("pc"), no, in.category().trim(), trim(in.description()),
                        in.frequency(), in.weight() == null ? 1.0 : in.weight(), trim(in.source())));
            }
            invalidateSelection(sc, "นำเข้าตัวเลือกปัญหาจาก CSV");
            return "นำเข้าตัวเลือกปัญหาจาก CSV " + inputs.size() + " รายการ" + (replace ? " (แทนที่ทั้งหมด)" : "");
        });
    }

    /**
     * แปลง CSV เป็นคำสั่งเพิ่มตัวเลือก พร้อมตรวจขนาด จำนวนแถว และรูปแบบตัวเลข.
     *
     * @param csv ข้อความ CSV
     * @return รายการตัวเลือก
     */
    static List<Commands.CandidateInput> parseCandidateCsv(String csv) {
        // Step 1: ตรวจขนาด
        if (csv == null || csv.isBlank()) {
            throw new DomainValidationException("csv", "ไม่มีข้อมูล CSV กรุณาวางข้อมูลหรือเลือกไฟล์");
        }
        if (csv.getBytes(StandardCharsets.UTF_8).length > DomainLimits.CSV_MAX_BYTES) {
            throw new DomainValidationException("csv", "ไฟล์ CSV ใหญ่เกิน " + DomainLimits.CSV_MAX_BYTES / 1000 + " KB");
        }
        List<List<String>> rows = Csv.parse(csv);
        // Step 2: ข้ามหัวตารางถ้ามี
        if (!rows.isEmpty() && rows.getFirst().stream().anyMatch(c -> c.equalsIgnoreCase("category")
                || c.equalsIgnoreCase("frequency") || c.contains("ปัญหา"))) {
            rows = rows.subList(1, rows.size());
        }
        if (rows.isEmpty()) {
            throw new DomainValidationException("csv", "ไม่พบแถวข้อมูลใน CSV");
        }
        if (rows.size() > DomainLimits.CSV_MAX_ROWS) {
            throw new DomainValidationException("csv", "CSV มีได้ไม่เกิน " + DomainLimits.CSV_MAX_ROWS + " แถว");
        }
        // Step 3: แปลงทีละแถว รูปแบบ: category,frequency[,weight[,description[,source]]]
        List<FieldError> errors = new ArrayList<>();
        List<Commands.CandidateInput> out = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) {
            List<String> r = rows.get(i);
            String field = "csv[แถว " + (i + 1) + "]";
            try {
                String category = r.get(0);
                int freq = Integer.parseInt(r.size() > 1 ? r.get(1) : "");
                Double weight = r.size() > 2 && !r.get(2).isBlank() ? Double.parseDouble(r.get(2)) : null;
                Commands.CandidateInput in = new Commands.CandidateInput(null, category, r.size() > 3 ? r.get(3) : null,
                        freq, weight, r.size() > 4 ? r.get(4) : null);
                InputValidator.candidate(field, in);
                out.add(in);
            } catch (NumberFormatException e) {
                errors.add(new FieldError(field, "รูปแบบไม่ถูกต้อง: ต้องเป็น ชื่อปัญหา,ความถี่(จำนวนเต็ม),น้ำหนัก(ตัวเลข),รายละเอียด,แหล่งข้อมูล"));
            } catch (DomainValidationException e) {
                errors.addAll(e.errors());
            }
        }
        if (!errors.isEmpty()) {
            throw new DomainValidationException(errors.size() > 20 ? errors.subList(0, 20) : errors);
        }
        return out;
    }

    /**
     * บันทึกการคัดเลือกปัญหา (ร่าง/รออนุมัติ). ถ้าแก้หลังอนุมัติ ระบบสร้าง revision ใหม่ที่ต้องอนุมัติใหม่.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param in      ข้อมูลการคัดเลือก
     * @return CAR หลังบันทึก พร้อมคำเตือนกติกาข้อ 14/16
     */
    public MutationResult saveSelection(String carId, long version, Commands.SelectionInput in) {
        DomainLimits.check().maxItems("selectedCandidateIds", in.selectedCandidateIds(), DomainLimits.MAX_ITEMS)
                .maxLength("decisionSummary", in.decisionSummary(), DomainLimits.LONG_TEXT)
                .maxLength("rationale", in.rationale(), DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, "SELECTION_SAVED", sc -> {
            // Step 1: แก้การคัดเลือกได้ในช่วงเดียวกับการแก้ตัวเลือกปัญหา
            sc.require(CarRules.canEditCandidates(sc.car));
            AnalysisRound round = sc.car.currentRound();
            List<String> ids = in.selectedCandidateIds() == null ? List.of() : List.copyOf(new HashSet<>(in.selectedCandidateIds()));
            String summary = isBlank(in.decisionSummary()) ? draftDecisionSummary(sc.car, ids) : in.decisionSummary().trim();
            Optional<ProblemSelection> latest = round.latestSelection();
            // Step 2: ถ้า revision ล่าสุดอนุมัติแล้ว → revision ใหม่ (เก็บประวัติ) ไม่เช่นนั้นแก้ revision เดิม
            int revision = latest.map(s -> s.status() == SelectionStatus.APPROVED ? s.revision() + 1 : s.revision()).orElse(1);
            String note = latest.filter(s -> s.status() == SelectionStatus.APPROVED)
                    .map(s -> "แก้การคัดเลือกหลังอนุมัติ ต้องอนุมัติใหม่").orElse(latest.map(ProblemSelection::changeNote).orElse(null));
            ProblemSelection sel = new ProblemSelection(latest.filter(s -> s.status() != SelectionStatus.APPROVED)
                    .map(ProblemSelection::id).orElse(Ids.next("sel")), revision, ids,
                    CarRules.requiredApproverRole(sc.car.getCarLevel()), null, null, summary, trim(in.rationale()),
                    latest.filter(s -> s.status() == SelectionStatus.CHANGED_AFTER_APPROVAL).isPresent()
                            ? SelectionStatus.CHANGED_AFTER_APPROVAL : SelectionStatus.PENDING,
                    sc.now(), sc.actor.id(), null, List.of(), note);
            List<ProblemSelection> history = new ArrayList<>(round.getSelectionHistory());
            if (latest.isPresent() && latest.get().status() != SelectionStatus.APPROVED) {
                history.set(history.size() - 1, sel);
            } else {
                history.add(sel);
            }
            round.setSelectionHistory(history);
            // Step 3: คำเตือน (ไม่บล็อก)
            sc.warnings.addAll(CarRules.selectionWarnings(sc.car, sel, null));
            return "บันทึกการคัดเลือกปัญหา revision " + revision + " (เลือก " + ids.size() + " รายการ)";
        });
    }

    /**
     * อนุมัติการคัดเลือกปัญหา (กติกาข้อ 13) โดยผู้กระทำปัจจุบันเป็นผู้อนุมัติ.
     *
     * @param carId        รหัส CAR
     * @param version      เวอร์ชัน
     * @param approvedDate วันที่อนุมัติ (null = วันนี้)
     * @return CAR หลังบันทึก พร้อมคำเตือนกติกาข้อ 14/16
     */
    public MutationResult approveSelection(String carId, long version, LocalDate approvedDate) {
        return support.mutate(carId, version, "SELECTION_APPROVED", sc -> {
            AnalysisRound round = sc.car.currentRound();
            ProblemSelection sel = round.latestSelection().orElse(null);
            LocalDate date = approvedDate == null ? sc.ctx.today() : approvedDate;
            // Step 1: Rules Engine (บทบาทผู้อนุมัติ เหตุผล วันที่ เลือกอย่างน้อย 1 รายการ)
            sc.require(CarRules.canApproveSelection(sc.car, sel, sc.actor, date, sc.ctx));
            if (sel.status() == SelectionStatus.APPROVED) {
                throw new BusinessRuleException("การคัดเลือกปัญหานี้อนุมัติแล้ว");
            }
            // Step 2: บันทึกการอนุมัติพร้อมคำเตือน ณ เวลานั้นเป็นหลักฐาน
            ProblemSelection approved = new ProblemSelection(sel.id(), sel.revision(), sel.selectedCandidateIds(),
                    sel.approverRole(), sc.actor.id(), date, sel.decisionSummary(), sel.rationale(),
                    SelectionStatus.APPROVED, sc.now(), sel.updatedBy(), sc.now(), sc.warnings, sel.changeNote());
            List<ProblemSelection> history = new ArrayList<>(round.getSelectionHistory());
            history.set(history.size() - 1, approved);
            round.setSelectionHistory(history);
            return "อนุมัติการคัดเลือกปัญหา revision " + sel.revision() + " โดย " + sc.actor.name() + " ("
                    + approved.approverRole().name() + ")" + (sc.warnings.isEmpty() ? "" : " คำเตือน: " + String.join("; ", sc.warnings));
        });
    }

    /**
     * ส่งกลับการคัดเลือกปัญหาพร้อมความเห็น (ยังคงรออนุมัติ).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param comment ความเห็น
     * @return CAR หลังบันทึก
     */
    public MutationResult returnSelection(String carId, long version, String comment) {
        DomainLimits.check().required("comment", comment, DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, "SELECTION_RETURNED", sc -> {
            sc.require(CarRules.canEditCandidates(sc.car));
            AnalysisRound round = sc.car.currentRound();
            ProblemSelection sel = round.latestSelection().filter(s -> s.status() != SelectionStatus.APPROVED)
                    .orElseThrow(() -> new BusinessRuleException("ไม่มีการคัดเลือกปัญหาที่รออนุมัติ"));
            List<ProblemSelection> history = new ArrayList<>(round.getSelectionHistory());
            history.set(history.size() - 1, new ProblemSelection(sel.id(), sel.revision(), sel.selectedCandidateIds(),
                    sel.approverRole(), null, null, sel.decisionSummary(), sel.rationale(), sel.status(), sc.now(),
                    sel.updatedBy(), null, List.of(), "ส่งกลับโดย " + sc.actor.name() + ": " + comment.trim()));
            round.setSelectionHistory(history);
            return "ส่งกลับการคัดเลือกปัญหา: " + comment.trim();
        });
    }

    /**
     * ร่างสรุปผลการตัดสินใจเลือกจากรายการที่เลือก (ผู้ใช้แก้ต่อได้).
     *
     * @param car          CAR
     * @param selectedIds  รหัสตัวเลือกที่เลือก
     * @return ข้อความสรุป
     */
    public static String draftDecisionSummary(Car car, List<String> selectedIds) {
        // Step 1: ใช้ผล Pareto เพื่อแสดงอันดับและสัดส่วน
        List<ParetoRow> rows = ParetoCalculator.compute(CarRules.paretoInputs(car.currentRound())).rows();
        List<String> parts = rows.stream().filter(r -> selectedIds.contains(r.id()))
                .map(r -> r.category() + " (อันดับ " + r.rank() + ", Freq. × Wt. = " + r.score().toPlainString()
                        + (r.cumulativePercent() == null ? "" : ", Cum. % = " + r.cumulativePercent().toPlainString()) + ")")
                .toList();
        // Step 2: ประกอบข้อความ
        return parts.isEmpty() ? "" : "เลือกปัญหาเพื่อดำเนินการวิเคราะห์: " + String.join("; ", parts);
    }

    /**
     * เมื่อข้อมูลตัวเลือก/ระดับ CAR เปลี่ยนหลังอนุมัติ: เพิ่ม revision สถานะ "ข้อมูลเปลี่ยนหลังอนุมัติ" (กติกาข้อ 15).
     *
     * @param sc   ขอบเขตคำสั่ง
     * @param note สิ่งที่เปลี่ยน
     */
    private static void invalidateSelection(MutationSupport.Scope sc, String note) {
        AnalysisRound round = sc.car.currentRound();
        round.latestSelection().filter(s -> s.status() == SelectionStatus.APPROVED).ifPresent(s -> {
            // Step 1: เก็บ revision เดิมไว้ แล้วต่อท้าย revision ที่ต้องอนุมัติใหม่
            List<ProblemSelection> history = new ArrayList<>(round.getSelectionHistory());
            history.add(s.markChanged(note, sc.now(), sc.actor.id()));
            round.setSelectionHistory(history);
            sc.warnings.add("ข้อมูลเปลี่ยนหลังอนุมัติ การคัดเลือกปัญหาต้องได้รับอนุมัติใหม่");
        });
    }

    // =================================================================================================
    // สาเหตุ (กติกาข้อ 2)
    // =================================================================================================

    /**
     * เพิ่มหรือแก้สาเหตุ (สาเหตุที่ยืนยันแล้วแก้ไม่ได้).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param causeId รหัสสาเหตุ (null = เพิ่มใหม่)
     * @param in      ข้อมูล
     * @return CAR หลังบันทึก
     */
    public MutationResult saveCause(String carId, long version, String causeId, Commands.CauseInput in) {
        InputValidator.cause(in);
        return support.mutate(carId, version, "CAUSE_SAVED", sc -> {
            // Step 1: สถานะต้องเป็นกำลังวิเคราะห์
            sc.require(CarRules.canModify(sc.car));
            if (sc.car.getStatus() != CarStatus.ANALYZING) {
                throw new BusinessRuleException("เพิ่มหรือแก้สาเหตุได้เฉพาะสถานะ \"กำลังวิเคราะห์\"");
            }
            AnalysisRound round = sc.car.currentRound();
            validateMethods(sc.ctx, in.methodIds());
            Set<String> analysisIds = round.getAnalyses().stream().map(AnalysisArtifact::id).collect(Collectors.toSet());
            if (in.analysisIds() != null && !analysisIds.containsAll(in.analysisIds())) {
                throw new DomainValidationException("analysisIds", "มีผลวิเคราะห์ที่ไม่อยู่ในรอบปัจจุบัน");
            }
            // Step 2: เพิ่มหรือแก้
            Cause c;
            if (causeId == null) {
                limit(round.getCauses().size(), "causes");
                c = new Cause();
                c.setId(Ids.next("cause"));
                c.setAnalystId(sc.actor.id());
                round.getCauses().add(c);
            } else {
                c = findCause(round, causeId);
                if (c.getStatus() == CauseStatus.CONFIRMED) {
                    throw new BusinessRuleException("สาเหตุที่ยืนยันแล้วแก้ไขไม่ได้ หากมีข้อมูลใหม่ให้เพิ่มสาเหตุใหม่");
                }
                if (c.getStatus() == CauseStatus.PENDING_CONFIRMATION) {
                    c.setStatus(CauseStatus.HYPOTHESIS);
                    sc.warnings.add("แก้ไขสาเหตุที่รอยืนยัน สถานะกลับเป็นสมมติฐาน ต้องขอยืนยันใหม่");
                }
            }
            c.setDescription(in.description().trim());
            c.setCategory(trim(in.category()));
            c.setMethodIds(in.methodIds() == null ? List.of() : in.methodIds());
            c.setAnalysisIds(in.analysisIds() == null ? List.of() : in.analysisIds());
            c.setConfidence(in.confidence());
            c.setConfidenceRationale(trim(in.confidenceRationale()));
            return (causeId == null ? "เพิ่ม" : "แก้ไข") + "สาเหตุ \"" + c.getDescription() + "\"";
        });
    }

    /**
     * แนบหลักฐานให้สาเหตุ.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param causeId รหัสสาเหตุ
     * @param in      หลักฐาน
     * @return CAR หลังบันทึก
     */
    public MutationResult addCauseEvidence(String carId, long version, String causeId, Commands.EvidenceInput in) {
        InputValidator.evidence("evidence", in);
        return support.mutate(carId, version, "CAUSE_EVIDENCE_ADDED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            Cause c = findCause(sc.car.currentRound(), causeId);
            if (c.getStatus() == CauseStatus.CONFIRMED) {
                throw new BusinessRuleException("สาเหตุที่ยืนยันแล้วแก้ไขไม่ได้");
            }
            if (in.methodId() != null) {
                validateMethods(sc.ctx, List.of(in.methodId()));
            }
            limit(c.getEvidence().size(), "evidence");
            Evidence e = toEvidence(List.of(in), sc).getFirst();
            c.getEvidence().add(e);
            return "แนบหลักฐาน \"" + e.title() + "\" ให้สาเหตุ \"" + c.getDescription() + "\"";
        });
    }

    /**
     * ขอยืนยันสาเหตุ (ตรวจหลักฐานตามกติกาข้อ 2 ก่อนส่งเข้าคิวอนุมัติ).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param causeId รหัสสาเหตุ
     * @return CAR หลังบันทึก
     */
    public MutationResult requestCauseConfirmation(String carId, long version, String causeId) {
        return support.mutate(carId, version, "CAUSE_CONFIRMATION_REQUESTED", sc -> {
            Cause c = findCause(sc.car.currentRound(), causeId);
            if (c.getStatus() != CauseStatus.HYPOTHESIS) {
                throw new BusinessRuleException("ขอยืนยันได้เฉพาะสาเหตุที่เป็นสมมติฐาน");
            }
            sc.require(CarRules.causeEvidenceCheck(sc.car, c, sc.ctx));
            c.setStatus(CauseStatus.PENDING_CONFIRMATION);
            c.setRequestedAt(sc.now());
            return "ขอยืนยันสาเหตุ \"" + c.getDescription() + "\"";
        });
    }

    /**
     * ผู้ทบทวนยืนยันสาเหตุ (กติกาข้อ 2) — ผู้อนุมัติคนเดียวกับผู้วิเคราะห์ได้รับคำเตือน ไม่บล็อก.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param causeId รหัสสาเหตุ
     * @param comment ความเห็น
     * @return CAR หลังบันทึก
     */
    public MutationResult confirmCause(String carId, long version, String causeId, String comment) {
        return support.mutate(carId, version, "CAUSE_CONFIRMED", sc -> {
            Cause c = findCause(sc.car.currentRound(), causeId);
            if (c.getStatus() == CauseStatus.CONFIRMED || c.getStatus() == CauseStatus.REJECTED) {
                throw new BusinessRuleException("สาเหตุนี้ได้รับการพิจารณาแล้ว");
            }
            // Step 1: Rules Engine ตรวจหลักฐาน วิธีวิเคราะห์ และผู้อนุมัติ
            sc.require(CarRules.canConfirmCause(sc.car, c, sc.actor, sc.ctx));
            // Step 2: บันทึกการยืนยันพร้อมคำเตือนเป็นหลักฐาน
            c.setStatus(CauseStatus.CONFIRMED);
            c.setConfirmedBy(sc.actor.id());
            c.setConfirmedAt(sc.now());
            c.setReviewComment(trim(comment));
            c.setApprovalWarnings(sc.warnings);
            return "ยืนยันสาเหตุ \"" + c.getDescription() + "\" โดย " + sc.actor.name()
                    + (sc.warnings.isEmpty() ? "" : " คำเตือน: " + String.join("; ", sc.warnings));
        });
    }

    /**
     * ผู้ทบทวนส่งกลับสาเหตุ (กลับเป็นสมมติฐาน) หรือตัดสาเหตุออก.
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param causeId รหัสสาเหตุ
     * @param comment ความเห็น (บังคับ)
     * @param exclude true = ตัดออก, false = ส่งกลับเป็นสมมติฐาน
     * @return CAR หลังบันทึก
     */
    public MutationResult returnCause(String carId, long version, String causeId, String comment, boolean exclude) {
        DomainLimits.check().required("comment", comment, DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, exclude ? "CAUSE_EXCLUDED" : "CAUSE_RETURNED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            Cause c = findCause(sc.car.currentRound(), causeId);
            if (c.getStatus() == CauseStatus.CONFIRMED) {
                throw new BusinessRuleException("สาเหตุที่ยืนยันแล้วเปลี่ยนสถานะไม่ได้ หากผิดพลาดให้เปิดรอบวิเคราะห์ใหม่");
            }
            c.setStatus(exclude ? CauseStatus.REJECTED : CauseStatus.HYPOTHESIS);
            c.setReviewComment(comment.trim());
            return (exclude ? "ตัดสาเหตุออก" : "ส่งกลับสาเหตุ") + " \"" + c.getDescription() + "\": " + comment.trim();
        });
    }

    // =================================================================================================
    // ผลวิเคราะห์ (Pareto, FMEA, Fishbone, 5 Whys, ODC, Bottleneck, สถิติ, ผลภายนอก)
    // =================================================================================================

    /**
     * เพิ่มหรือแก้ผลวิเคราะห์ในรอบปัจจุบัน.
     *
     * @param carId      รหัส CAR
     * @param version    เวอร์ชัน
     * @param analysisId รหัสผลวิเคราะห์ (null = เพิ่มใหม่)
     * @param in         ข้อมูล
     * @return CAR หลังบันทึก
     */
    public MutationResult saveAnalysis(String carId, long version, String analysisId, Commands.AnalysisInput in) {
        InputValidator.analysis(in);
        return support.mutate(carId, version, "ANALYSIS_SAVED", sc -> {
            // Step 1: แก้ไขได้ (ไม่ปิด/ไม่พัก) และไม่ใช่ร่าง
            sc.require(CarRules.canModify(sc.car));
            if (sc.car.getStatus() == CarStatus.DRAFT) {
                throw new BusinessRuleException("ส่ง CAR ก่อนจึงบันทึกผลวิเคราะห์ได้");
            }
            if (in.methodId() != null) {
                validateMethods(sc.ctx, List.of(in.methodId()));
            }
            AnalysisRound round = sc.car.currentRound();
            Set<String> causeIds = round.getCauses().stream().map(Cause::getId).collect(Collectors.toSet());
            if (in.causeIds() != null && !causeIds.containsAll(in.causeIds())) {
                throw new DomainValidationException("causeIds", "มีสาเหตุที่ไม่อยู่ในรอบปัจจุบัน");
            }
            // Step 2: เพิ่มหรือแทนที่ (record immutable)
            String id = analysisId == null ? Ids.next("ana") : analysisId;
            OffsetDateTime createdAt = analysisId == null ? sc.now() : round.getAnalyses().stream()
                    .filter(a -> a.id().equals(id)).findFirst().map(AnalysisArtifact::createdAt).orElse(sc.now());
            AnalysisArtifact art = new AnalysisArtifact(id, in.kind(), in.methodId(), in.title().trim(), in.causeIds(),
                    sc.actor.id(), createdAt, in.data());
            if (analysisId == null) {
                limit(round.getAnalyses().size(), "analyses");
            }
            replaceOrAdd(round.getAnalyses(), art, a -> a.id().equals(id), analysisId != null, "ผลวิเคราะห์");
            return (analysisId == null ? "เพิ่ม" : "แก้ไข") + "ผลวิเคราะห์ " + in.kind().thaiLabel() + " \"" + art.title() + "\"";
        });
    }

    /**
     * ลบผลวิเคราะห์ (ถ้าสาเหตุที่ยืนยันแล้วอ้างถึงอยู่ ห้ามลบ).
     *
     * @param carId      รหัส CAR
     * @param version    เวอร์ชัน
     * @param analysisId รหัสผลวิเคราะห์
     * @return CAR หลังบันทึก
     */
    public MutationResult deleteAnalysis(String carId, long version, String analysisId) {
        return support.mutate(carId, version, "ANALYSIS_DELETED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            AnalysisRound round = sc.car.currentRound();
            AnalysisArtifact art = round.getAnalyses().stream().filter(a -> a.id().equals(analysisId)).findFirst()
                    .orElseThrow(() -> new NotFoundException("ไม่พบผลวิเคราะห์รหัส " + analysisId));
            boolean usedByConfirmed = round.getCauses().stream().filter(c -> c.getStatus() == CauseStatus.CONFIRMED)
                    .anyMatch(c -> c.getAnalysisIds().contains(analysisId) || art.causeIds().contains(c.getId()));
            if (usedByConfirmed) {
                throw new BusinessRuleException("ผลวิเคราะห์นี้เป็นหลักฐานของสาเหตุที่ยืนยันแล้ว ลบไม่ได้");
            }
            round.getAnalyses().remove(art);
            round.getCauses().forEach(c -> c.setAnalysisIds(c.getAnalysisIds().stream().filter(x -> !x.equals(analysisId)).toList()));
            return "ลบผลวิเคราะห์ \"" + art.title() + "\"";
        });
    }

    // =================================================================================================
    // มาตรการและการตรวจประสิทธิผล (กติกาข้อ 3–6, 12)
    // =================================================================================================

    /**
     * เพิ่มหรือแก้มาตรการ (ต้องผูกสาเหตุที่ยืนยันแล้ว มี owner และ due date).
     *
     * @param carId    รหัส CAR
     * @param version  เวอร์ชัน
     * @param actionId รหัสมาตรการ (null = เพิ่มใหม่)
     * @param in       ข้อมูล
     * @return CAR หลังบันทึก
     */
    public MutationResult saveAction(String carId, long version, String actionId, Commands.ActionInput in) {
        InputValidator.action(in);
        return support.mutate(carId, version, "ACTION_SAVED", sc -> {
            // Step 1: สถานะที่วางแผนได้
            sc.require(CarRules.canPlanActions(sc.car));
            AnalysisRound round = sc.car.currentRound();
            CorrectiveAction a;
            if (actionId == null) {
                limit(round.getActions().size(), "actions");
                a = new CorrectiveAction();
                a.setId(Ids.next("act"));
                a.setCreatedAt(sc.now());
            } else {
                a = round.getActions().stream().filter(x -> x.getId().equals(actionId)).findFirst()
                        .orElseThrow(() -> new NotFoundException("ไม่พบมาตรการรหัส " + actionId));
                if (a.getStatus() != ActionStatus.PLANNED) {
                    throw new BusinessRuleException("แก้ได้เฉพาะมาตรการที่ยังอยู่ในขั้นวางแผน");
                }
            }
            a.setCauseId(in.causeId());
            a.setTitle(in.title().trim());
            a.setDescription(trim(in.description()));
            a.setOwnerId(in.ownerId());
            a.setDueDate(in.dueDate());
            a.setKpi(in.kpi());
            a.setStandardize(in.standardize());
            a.setApprovedBy(null);
            a.setApprovedAt(null);
            // Step 2: Rules Engine กติกาข้อ 3, 4 (KPI ตรวจตอนอนุมัติ/เริ่มดำเนินการ)
            sc.require(RuleResult.of(CarRules.actionBlockers(sc.car, a, sc.ctx, false), List.of()));
            if (a.getKpi() == null || !a.getKpi().isComplete()) {
                sc.warnings.add("ยังไม่ได้กำหนดเกณฑ์ผ่าน/ไม่ผ่านของ KPI ต้องกำหนดก่อนอนุมัติและเริ่มดำเนินการ");
            }
            if (a.getDueDate().isBefore(sc.ctx.today())) {
                sc.warnings.add("วันครบกำหนดเป็นวันที่ผ่านมาแล้ว");
            }
            // Step 3: เพิ่มเข้ารอบ (ถ้าใหม่)
            if (actionId == null) {
                round.getActions().add(a);
            }
            return (actionId == null ? "เพิ่ม" : "แก้ไข") + "มาตรการ \"" + a.getTitle() + "\" ผู้รับผิดชอบ "
                    + sc.ctx.userName(a.getOwnerId()) + " ครบกำหนด " + a.getDueDate();
        });
    }

    /**
     * ลบมาตรการที่ยังอยู่ในขั้นวางแผน.
     *
     * @param carId    รหัส CAR
     * @param version  เวอร์ชัน
     * @param actionId รหัสมาตรการ
     * @return CAR หลังบันทึก
     */
    public MutationResult deleteAction(String carId, long version, String actionId) {
        return support.mutate(carId, version, "ACTION_DELETED", sc -> {
            sc.require(CarRules.canPlanActions(sc.car));
            AnalysisRound round = sc.car.currentRound();
            CorrectiveAction a = round.getActions().stream().filter(x -> x.getId().equals(actionId)).findFirst()
                    .orElseThrow(() -> new NotFoundException("ไม่พบมาตรการรหัส " + actionId));
            if (a.getStatus() != ActionStatus.PLANNED) {
                throw new BusinessRuleException("ลบได้เฉพาะมาตรการที่ยังอยู่ในขั้นวางแผน");
            }
            round.getActions().remove(a);
            return "ลบมาตรการ \"" + a.getTitle() + "\"";
        });
    }

    /**
     * อัปเดตความคืบหน้าของมาตรการ (PLANNED → IN_PROGRESS → DONE) ในสถานะกำลังดำเนินการ.
     *
     * @param carId    รหัส CAR
     * @param version  เวอร์ชัน
     * @param actionId รหัสมาตรการ
     * @param status   สถานะใหม่ (IN_PROGRESS หรือ DONE)
     * @return CAR หลังบันทึก
     */
    public MutationResult updateActionProgress(String carId, long version, String actionId, ActionStatus status) {
        return support.mutate(carId, version, "ACTION_PROGRESS", sc -> {
            // Step 1: สถานะ CAR ต้องกำลังดำเนินการ
            sc.require(CarRules.canModify(sc.car));
            if (sc.car.getStatus() != CarStatus.IN_PROGRESS) {
                throw new BusinessRuleException("อัปเดตความคืบหน้าได้เฉพาะเมื่อ CAR อยู่ในสถานะ \"กำลังดำเนินการ\"");
            }
            CorrectiveAction a = sc.car.currentRound().activeActions().stream().filter(x -> x.getId().equals(actionId))
                    .findFirst().orElseThrow(() -> new NotFoundException("ไม่พบมาตรการรหัส " + actionId));
            // Step 2: ลำดับที่อนุญาต
            boolean ok = (status == ActionStatus.IN_PROGRESS && a.getStatus() == ActionStatus.PLANNED)
                    || (status == ActionStatus.DONE && (a.getStatus() == ActionStatus.IN_PROGRESS || a.getStatus() == ActionStatus.PLANNED));
            if (!ok) {
                throw new BusinessRuleException("เปลี่ยนสถานะมาตรการจาก \"" + a.getStatus().thaiLabel() + "\" เป็น \""
                        + (status == null ? "-" : status.thaiLabel()) + "\" ไม่ได้");
            }
            if (sc.ctx.actor() != null && !sc.actor.id().equals(a.getOwnerId())) {
                sc.warnings.add("ผู้อัปเดตไม่ใช่ผู้รับผิดชอบมาตรการนี้");
            }
            // Step 3: บันทึกเวลา
            if (status == ActionStatus.IN_PROGRESS || a.getStartedAt() == null) {
                a.setStartedAt(sc.now());
            }
            if (status == ActionStatus.DONE) {
                a.setCompletedAt(sc.now());
            }
            a.setStatus(status);
            return "มาตรการ \"" + a.getTitle() + "\" → " + status.thaiLabel();
        });
    }

    /**
     * บันทึกผลตรวจประสิทธิผลของมาตรการ (รอผู้ทบทวนตัดสิน).
     *
     * @param carId    รหัส CAR
     * @param version  เวอร์ชัน
     * @param actionId รหัสมาตรการ
     * @param in       ผลตรวจ
     * @return CAR หลังบันทึก
     */
    public MutationResult recordEffectiveness(String carId, long version, String actionId, Commands.EffectivenessInput in) {
        DomainLimits.check().maxLength("dataSource", in.dataSource(), DomainLimits.SHORT_TEXT)
                .maxLength("comment", in.comment(), DomainLimits.LONG_TEXT).maxItems("evidence", in.evidence(), 20)
                .fail(Double.isNaN(in.measuredValue()) || Double.isInfinite(in.measuredValue()), "measuredValue", "ค่าที่วัดได้ไม่ถูกต้อง")
                .throwIfInvalid();
        if (in.evidence() != null) {
            in.evidence().forEach(e -> InputValidator.evidence("evidence", e));
        }
        return support.mutate(carId, version, "EFFECTIVENESS_RECORDED", sc -> {
            CorrectiveAction a = sc.car.currentRound().activeActions().stream().filter(x -> x.getId().equals(actionId))
                    .findFirst().orElseThrow(() -> new NotFoundException("ไม่พบมาตรการรหัส " + actionId));
            // Step 1: Rules Engine (กติกาข้อ 12)
            sc.require(CarRules.canRecordEffectiveness(sc.car, a, in.sampleSize(), in.dataSource(), in.sameDefinition(), sc.ctx));
            // Step 2: เทียบเกณฑ์ (ข้อมูลประกอบ) แล้วบันทึกรอผู้ทบทวน
            boolean meets = a.getKpi().meets(in.measuredValue());
            EffectivenessCheck check = new EffectivenessCheck(Ids.next("chk"), in.measuredValue(), in.sampleSize(),
                    in.dataSource().trim(), in.sameDefinition(), trim(in.comment()), toEvidence(in.evidence(), sc),
                    sc.actor.id(), sc.now(), meets, Verdict.PENDING, null, null, null, sc.warnings);
            a.getChecks().add(check);
            return "บันทึกผลตรวจประสิทธิผลของ \"" + a.getTitle() + "\": ค่า " + in.measuredValue() + " (n=" + in.sampleSize()
                    + ") " + (meets ? "ถึงเกณฑ์" : "ไม่ถึงเกณฑ์") + " — รอผู้ทบทวนตัดสิน";
        });
    }

    /**
     * ผู้ทบทวนตัดสินผลตรวจประสิทธิผล (PASS/FAIL).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param checkId รหัสผลตรวจ
     * @param verdict คำตัดสิน
     * @param comment ความเห็น
     * @return CAR หลังบันทึก
     */
    public MutationResult reviewEffectiveness(String carId, long version, String checkId, Verdict verdict, String comment) {
        DomainLimits.check().fail(verdict == null || verdict == Verdict.PENDING, "verdict", "ต้องเลือกผ่านหรือไม่ผ่าน")
                .maxLength("comment", comment, DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, "EFFECTIVENESS_REVIEWED", sc -> {
            // Step 1: หาผลตรวจ
            CorrectiveAction action = null;
            EffectivenessCheck check = null;
            for (CorrectiveAction a : sc.car.currentRound().activeActions()) {
                for (EffectivenessCheck c : a.getChecks()) {
                    if (c.id().equals(checkId)) {
                        action = a;
                        check = c;
                    }
                }
            }
            if (check == null) {
                throw new NotFoundException("ไม่พบผลตรวจประสิทธิผลรหัส " + checkId);
            }
            // Step 2: Rules Engine
            sc.require(CarRules.canReviewEffectiveness(sc.car, check, sc.actor));
            if (verdict == Verdict.PASS && !check.meetsCriteria()) {
                sc.warnings.add("ค่าที่วัดได้ไม่ถึงเกณฑ์ KPI แต่ผู้ทบทวนตัดสินว่าผ่าน — โปรดระบุเหตุผลในความเห็น");
                if (isBlank(comment)) {
                    throw new BusinessRuleException("ตัดสินผ่านทั้งที่ค่าไม่ถึงเกณฑ์ ต้องระบุเหตุผลในความเห็น");
                }
            }
            // Step 3: บันทึกคำตัดสินและสถานะมาตรการ
            List<EffectivenessCheck> checks = new ArrayList<>(action.getChecks());
            checks.set(checks.indexOf(check), check.withVerdict(verdict, sc.actor.id(), sc.now(), trim(comment)));
            action.setChecks(checks);
            action.setStatus(verdict == Verdict.PASS ? ActionStatus.VERIFIED_PASS : ActionStatus.VERIFIED_FAIL);
            if (verdict == Verdict.FAIL) {
                sc.warnings.add("ตรวจไม่ผ่าน: ต้องย้อนกลับไป \"กำลังวิเคราะห์\" (เปิดรอบใหม่) หรือ \"วางแผนมาตรการแล้ว\" ห้ามปิด CAR");
            }
            return "ผลตรวจประสิทธิผลของ \"" + action.getTitle() + "\": " + verdict.thaiLabel() + " โดย " + sc.actor.name()
                    + (isBlank(comment) ? "" : " (" + comment.trim() + ")");
        });
    }

    // =================================================================================================
    // หน้าอนุมัติ: ตัดสินรายการในคิว
    // =================================================================================================

    /**
     * ตัดสินรายการในคิวอนุมัติ (ยืนยันสาเหตุ, อนุมัติมาตรการ, ผลตรวจประสิทธิผล, คัดเลือกปัญหา, Reject, Reopen).
     *
     * @param cmd คำตัดสิน
     * @return CAR หลังบันทึก
     */
    public MutationResult decide(Commands.Decide cmd) {
        // Step 1: ตรวจข้อมูลพื้นฐาน
        DomainLimits.check().fail(cmd.type() == null, "type", "ไม่ระบุชนิดรายการ")
                .fail(cmd.decision() == null, "decision", "ไม่ระบุคำตัดสิน")
                .maxLength("comment", cmd.comment(), DomainLimits.LONG_TEXT).throwIfInvalid();
        boolean approve = cmd.decision() == Commands.Decision.APPROVE || cmd.decision() == Commands.Decision.PASS;
        // Step 2: ส่งต่อไปยังคำสั่งที่ตรงชนิด (ทุกคำสั่งตรวจกติกาเอง)
        return switch (cmd.type()) {
            case PROBLEM_SELECTION -> approve ? approveSelection(cmd.carId(), cmd.version(), cmd.approvedDate())
                    : returnSelection(cmd.carId(), cmd.version(), cmd.comment());
            case CAUSE_CONFIRMATION -> approve ? confirmCause(cmd.carId(), cmd.version(), cmd.targetId(), cmd.comment())
                    : returnCause(cmd.carId(), cmd.version(), cmd.targetId(), cmd.comment(), false);
            case ACTION_PLAN -> approve
                    ? transition(cmd.carId(), cmd.version(), new Commands.Transition(CarStatus.ACTION_APPROVED, cmd.comment(), null, List.of()))
                    : returnActionPlan(cmd.carId(), cmd.version(), cmd.comment());
            case EFFECTIVENESS -> reviewEffectiveness(cmd.carId(), cmd.version(), cmd.targetId(),
                    approve ? Verdict.PASS : Verdict.FAIL, cmd.comment());
            case REJECT -> {
                if (!approve) {
                    throw new BusinessRuleException("รายการ Reject รองรับเฉพาะการยืนยันไม่รับดำเนินการ");
                }
                yield transition(cmd.carId(), cmd.version(), new Commands.Transition(CarStatus.REJECTED, cmd.comment(), null, List.of()));
            }
            case REOPEN -> {
                if (!approve) {
                    throw new BusinessRuleException("รายการ Reopen รองรับเฉพาะการยืนยันเปิดใหม่");
                }
                yield transition(cmd.carId(), cmd.version(), new Commands.Transition(CarStatus.ANALYZING, cmd.comment(), null,
                        cmd.evidence() == null ? List.of() : cmd.evidence()));
            }
        };
    }

    /**
     * ส่งกลับแผนมาตรการพร้อมความเห็น (สถานะยังคงเป็นวางแผนมาตรการแล้ว).
     *
     * @param carId   รหัส CAR
     * @param version เวอร์ชัน
     * @param comment ความเห็น
     * @return CAR หลังบันทึก
     */
    public MutationResult returnActionPlan(String carId, long version, String comment) {
        DomainLimits.check().required("comment", comment, DomainLimits.LONG_TEXT).throwIfInvalid();
        return support.mutate(carId, version, "ACTION_PLAN_RETURNED", sc -> {
            sc.require(CarRules.canModify(sc.car));
            if (sc.car.getStatus() != CarStatus.ACTION_PLANNED) {
                throw new BusinessRuleException("ส่งกลับแผนมาตรการได้เฉพาะสถานะ \"วางแผนมาตรการแล้ว\"");
            }
            if (!sc.actor.isReviewer()) {
                throw new BusinessRuleException("ส่งกลับแผนมาตรการทำได้โดยผู้ทบทวน (Reviewer/EPG/PM) เท่านั้น");
            }
            return "ส่งกลับแผนมาตรการ: " + comment.trim();
        });
    }

    // =================================================================================================
    // ตัวช่วย
    // =================================================================================================

    /**
     * กำหนดฟิลด์ CAR Information ร่วมกันระหว่างสร้างและแก้ไข.
     *
     * @param car           CAR
     * @param ctx           บริบท
     * @param level         ระดับ CAR
     * @param projectCode   รหัสโครงการ
     * @param name          ชื่อ CAR
     * @param ownerId       เจ้าของ
     * @param team          ทีม
     * @param process       กระบวนการ
     * @param priority      ความสำคัญ
     * @param score         คะแนน priority
     * @param related       CAR ที่เกี่ยวข้อง
     * @param recurring     เกิดซ้ำ
     */
    private void applyInfo(Car car, RuleContext ctx, CarLevel level, String projectCode, String name, String ownerId,
                           String team, String process, com.example.car.domain.model.Priority priority,
                           com.example.car.domain.model.PriorityScore score, List<String> related, boolean recurring) {
        // Step 1: ชื่อโครงการมาจากรายการ Project ในหน้าตั้งค่า
        car.setCarLevel(level);
        car.setProjectCode(isBlank(projectCode) ? null : projectCode.trim());
        car.setProjectName(isBlank(projectCode) ? null : ctx.settings().getProjects().stream()
                .filter(p -> p.code().equals(projectCode.trim())).map(Project::name).findFirst().orElse(null));
        car.setCarName(name.trim());
        car.setCarOwnerId(ownerId);
        car.setTeam(trim(team));
        car.setProcess(trim(process));
        car.setPriority(priority == null ? com.example.car.domain.model.Priority.MEDIUM : priority);
        car.setPriorityScore(score);
        // Step 2: related CAR ต้องมีอยู่จริงและไม่ใช่ตัวเอง
        List<String> rel = related == null ? List.of() : related.stream().distinct()
                .filter(id -> !id.equals(car.getId())).toList();
        for (String id : rel) {
            if (cars.findById(id).isEmpty()) {
                throw new DomainValidationException("relatedCarIds", "ไม่พบ CAR ที่เกี่ยวข้องรหัส " + id);
            }
        }
        car.setRelatedCarIds(rel);
        car.setRecurring(recurring);
    }

    /**
     * ตรวจข้อมูลอ้างอิง (เจ้าของ CAR, โครงการ, Organizational Focus).
     *
     * @param ctx         บริบท
     * @param level       ระดับ CAR
     * @param projectCode รหัสโครงการ
     * @param ownerId     เจ้าของ CAR
     * @param focusId     Organizational Focus
     */
    private static void validateReferences(RuleContext ctx, CarLevel level, String projectCode, String ownerId, String focusId) {
        DomainLimits.check()
                .fail(ownerId != null && ctx.user(ownerId).isEmpty(), "carOwnerId", "ไม่พบผู้ใช้ที่เลือกเป็นเจ้าของ CAR")
                .fail(level == CarLevel.PROJECT && isBlank(projectCode), "projectCode", "CAR ระดับโครงการต้องเลือกโครงการ")
                .fail(!isBlank(projectCode) && ctx.settings().getProjects().stream().noneMatch(p -> p.code().equals(projectCode.trim())),
                        "projectCode", "ไม่พบโครงการที่เลือก กรุณาเพิ่มในหน้าตั้งค่าก่อน")
                .fail(!isBlank(focusId) && ctx.settings().getOrganizationalFocus().stream().noneMatch(f -> f.id().equals(focusId)),
                        "organizationalFocusId", "ไม่พบ Organizational Focus ที่เลือก")
                .throwIfInvalid();
    }

    /**
     * ตรวจว่าวิธีวิเคราะห์มีอยู่ใน Catalog.
     *
     * @param ctx       บริบท
     * @param methodIds รหัสวิธี
     */
    private static void validateMethods(RuleContext ctx, List<String> methodIds) {
        if (methodIds == null) {
            return;
        }
        for (String m : methodIds) {
            if (ctx.method(m).isEmpty()) {
                throw new DomainValidationException("methodIds", "ไม่พบวิธีวิเคราะห์รหัส " + m);
            }
        }
    }

    /**
     * สร้าง CAR Code ตามรูปแบบ เช่น CAR-{YYYY}-{NNNN} โดยหาเลขลำดับถัดไปจากรหัสที่มีอยู่.
     *
     * @param pattern รูปแบบ
     * @param now     เวลาปัจจุบัน
     * @return CAR Code ใหม่
     */
    String generateCode(String pattern, OffsetDateTime now) {
        // Step 1: แทนที่ปี
        String withYear = pattern.replace("{YYYY}", String.valueOf(now.getYear()));
        // Step 2: หาเลขลำดับมากที่สุดที่ตรงรูปแบบ
        Matcher m = Pattern.compile("\\{(N+)}").matcher(withYear);
        if (!m.find()) {
            return withYear + "-" + (cars.findAll().size() + 1);
        }
        int width = m.group(1).length();
        String regex = "^" + Pattern.quote(withYear.substring(0, m.start())) + "(\\d+)"
                + Pattern.quote(withYear.substring(m.end())) + "$";
        Pattern p = Pattern.compile(regex, Pattern.CASE_INSENSITIVE);
        int max = cars.findAll().stream().map(c -> p.matcher(c.getCarCode() == null ? "" : c.getCarCode()))
                .filter(Matcher::matches).mapToInt(x -> Integer.parseInt(x.group(1))).max().orElse(0);
        // Step 3: ประกอบรหัสใหม่ (กันชนกับรหัสที่กำหนดเอง)
        String code;
        int next = max;
        do {
            next++;
            code = withYear.substring(0, m.start()) + String.format(Locale.ROOT, "%0" + width + "d", next)
                    + withYear.substring(m.end());
        } while (cars.existsByCode(code, null));
        return code;
    }

    /**
     * แปลงหลักฐานที่ส่งเข้ามาเป็น Evidence.
     *
     * @param inputs หลักฐาน
     * @param sc     ขอบเขตคำสั่ง
     * @return รายการ Evidence
     */
    private static List<Evidence> toEvidence(List<Commands.EvidenceInput> inputs, MutationSupport.Scope sc) {
        if (inputs == null) {
            return List.of();
        }
        return inputs.stream().map(e -> new Evidence(Ids.next("ev"), e.title().trim(), trim(e.url()), trim(e.description()),
                isBlank(e.methodId()) ? null : e.methodId(), sc.actor.id(), sc.now())).toList();
    }

    /**
     * หาสาเหตุในรอบ.
     *
     * @param round   รอบ
     * @param causeId รหัสสาเหตุ
     * @return สาเหตุ
     */
    private static Cause findCause(AnalysisRound round, String causeId) {
        return round.getCauses().stream().filter(c -> c.getId().equals(causeId)).findFirst()
                .orElseThrow(() -> new NotFoundException("ไม่พบสาเหตุรหัส " + causeId + " ในรอบวิเคราะห์ปัจจุบัน"));
    }

    /**
     * แทนที่รายการเดิมหรือเพิ่มใหม่.
     *
     * @param list     รายการ
     * @param item     รายการใหม่
     * @param match    เงื่อนไขหารายการเดิม
     * @param mustExist ต้องมีรายการเดิมหรือไม่ (โหมดแก้ไข)
     * @param label    ชื่อสำหรับข้อความ
     * @param <T>      ชนิด
     */
    private static <T> void replaceOrAdd(List<T> list, T item, java.util.function.Predicate<T> match, boolean mustExist, String label) {
        for (int i = 0; i < list.size(); i++) {
            if (match.test(list.get(i))) {
                list.set(i, item);
                return;
            }
        }
        if (mustExist) {
            throw new NotFoundException("ไม่พบ" + label + "ที่ต้องการแก้ไข");
        }
        list.add(item);
    }

    /**
     * จำกัดจำนวนรายการย่อย.
     *
     * @param current จำนวนปัจจุบัน
     * @param field   ชื่อฟิลด์
     */
    private static void limit(int current, String field) {
        if (current >= DomainLimits.MAX_ITEMS) {
            throw new DomainValidationException(field, "มีได้ไม่เกิน " + DomainLimits.MAX_ITEMS + " รายการ");
        }
    }

    /**
     * ตัดช่องว่างหัวท้าย (ข้อความว่างคืน null).
     *
     * @param s ข้อความ
     * @return ข้อความที่ตัดแล้ว
     */
    static String trim(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    /**
     * ตรวจข้อความว่าง.
     *
     * @param s ข้อความ
     * @return true ถ้าว่าง
     */
    static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    /**
     * โหลดการตั้งค่าปัจจุบัน (ใช้โดย service อื่นในชั้นเดียวกัน).
     *
     * @return การตั้งค่า
     */
    Settings settings() {
        return settingsRepo.load();
    }
}
