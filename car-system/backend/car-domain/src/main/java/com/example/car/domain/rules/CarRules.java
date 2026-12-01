package com.example.car.domain.rules;

import com.example.car.domain.calc.ParetoCalculator;
import com.example.car.domain.calc.ParetoRow;
import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CauseStatus;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.EffectivenessCheck;
import com.example.car.domain.model.ProblemCandidate;
import com.example.car.domain.model.ProblemSelection;
import com.example.car.domain.model.Role;
import com.example.car.domain.model.SelectionStatus;
import com.example.car.domain.model.User;
import com.example.car.domain.model.Verdict;
import com.example.car.domain.model.analysis.AnalysisArtifact;
import com.example.car.domain.model.analysis.ParetoInput;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import static com.example.car.domain.model.CarStatus.*;

/**
 * Rules Engine ของ CAR: ฟังก์ชันล้วน (ไม่มี side effect) คืน {@link RuleResult} ที่มี blockers ภาษาไทย.
 * <p>ทุกการเปลี่ยนแปลงใน CarWorkflowService ต้องเรียกฟังก์ชันในคลาสนี้ก่อนบันทึกจริงเสมอ
 * และ UI ใช้ผลเดียวกันผ่าน {@code GET /cars/{id}/transitions} โดยไม่เขียนกติกาซ้ำ</p>
 */
public final class CarRules {

    /** ข้อความเมื่อยังไม่เลือกผู้กระทำ */
    public static final String NO_ACTOR = "กรุณาเลือกผู้ใช้ในเมนู \"ทำงานในนามของ\" ก่อนดำเนินการ";

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private CarRules() {
    }

    // ------------------------------------------------------------------------------------------------
    // การย้ายสถานะ
    // ------------------------------------------------------------------------------------------------

    /**
     * ตรวจว่าย้ายสถานะได้หรือไม่ ตามตาราง state machine อย่างเดียว (ยังไม่ตรวจเงื่อนไขธุรกิจ).
     *
     * @param car          CAR
     * @param targetStatus สถานะปลายทาง
     * @return ผลตรวจ
     */
    public static RuleResult canTransition(Car car, CarStatus targetStatus) {
        // Step 1: ตรวจตาราง state machine
        if (!CarStateMachine.allowedTargets(car).contains(targetStatus)) {
            return RuleResult.blocked(notInTable(car.getStatus(), targetStatus));
        }
        return RuleResult.ok();
    }

    /**
     * ตรวจว่าย้ายสถานะได้หรือไม่ ครบทุกกติกา (state machine + เงื่อนไขของสถานะปลายทาง).
     *
     * @param car     CAR
     * @param request คำขอ (ปลายทาง เหตุผล วันที่ทบทวน หลักฐาน)
     * @param ctx     บริบท (ค่าตั้ง เวลา ผู้กระทำ)
     * @return ผลตรวจพร้อม blockers ภาษาไทย
     */
    public static RuleResult canTransition(Car car, TransitionRequest request, RuleContext ctx) {
        // Step 1: ตรวจตาราง state machine ก่อน ถ้าไม่อยู่ในตารางหยุดทันที (กติกาข้อ 11)
        RuleResult table = canTransition(car, request.target());
        if (!table.allowed()) {
            return table;
        }
        List<String> b = new ArrayList<>();
        List<String> w = new ArrayList<>();

        // Step 2: ต้องมีผู้กระทำ
        if (ctx.actor() == null) {
            b.add(NO_ACTOR);
        }

        // Step 3: เหตุผลบังคับตามชนิดการย้าย
        TransitionKind kind = CarStateMachine.kindOf(car.getStatus(), request.target());
        if (CarStateMachine.requiresReason(kind) && isBlank(request.reason())) {
            b.add("ต้องระบุเหตุผลของการ" + kindLabel(kind));
        }

        // Step 4: ตรวจเงื่อนไขเฉพาะของแต่ละชนิด/ปลายทาง (pattern matching for switch)
        switch (kind) {
            case REJECT -> {
                requireReviewer(ctx, "ไม่รับดำเนินการ (Reject)", b);
            }
            case HOLD -> {
                if (request.expectedReviewDate() == null) {
                    b.add("ต้องระบุวันที่คาดว่าจะกลับมาทบทวน");
                } else if (request.expectedReviewDate().isBefore(ctx.today())) {
                    b.add("วันที่คาดว่าจะกลับมาทบทวนต้องไม่เป็นวันที่ผ่านมาแล้ว");
                }
            }
            case RESUME -> {
                // กลับไปสถานะก่อนหน้าเท่านั้น (ตรวจโดยตาราง state machine แล้ว)
            }
            case REOPEN -> reopenBlockers(car, request, ctx, b);
            case REANALYZE, REPLAN -> {
                if (activeActions(car).stream().noneMatch(a -> latestVerdict(a) == Verdict.FAIL)) {
                    b.add("ย้อนกลับได้เฉพาะเมื่อมีมาตรการที่ตรวจประสิทธิผลไม่ผ่านอย่างน้อย 1 รายการ");
                }
            }
            case FORWARD -> forwardBlockers(car, request.target(), ctx, b, w);
        }
        return RuleResult.of(b, w);
    }

    /**
     * ตรวจเงื่อนไขของการเดินหน้าตามเส้นทางหลัก.
     *
     * @param car    CAR
     * @param target ปลายทาง
     * @param ctx    บริบท
     * @param b      รายการ blockers ที่จะเติม
     * @param w      รายการคำเตือนที่จะเติม
     */
    private static void forwardBlockers(Car car, CarStatus target, RuleContext ctx, List<String> b, List<String> w) {
        AnalysisRound round = car.currentRound();
        switch (target) {
            // กติกาข้อ 1: ต้องมี problem statement และหลักฐานอย่างน้อย 1 รายการ
            case SUBMITTED -> {
                if (isBlank(car.getCarName())) {
                    b.add("ต้องระบุชื่อ CAR (CAR Name)");
                }
                if (car.getCarLevel() == null) {
                    b.add("ต้องระบุระดับ CAR (CAR Level)");
                }
                if (car.getCarLevel() == CarLevel.PROJECT && isBlank(car.getProjectCode())) {
                    b.add("CAR ระดับโครงการต้องเลือกโครงการ");
                }
                if (ctx.user(car.getCarOwnerId()).isEmpty()) {
                    b.add("ต้องระบุเจ้าของ CAR (CAR Owner)");
                }
                if (car.getProblemCollection() == null || !car.getProblemCollection().hasProblemStatement()) {
                    b.add("ต้องมี problem statement (ProblemCollection.description) ใน Problem Collection Information");
                }
                if (car.getEvidence().isEmpty()) {
                    b.add("ต้องแนบหลักฐานอย่างน้อย 1 รายการ");
                }
            }
            // กติกาข้อ 13: ต้องมี ProblemSelection ที่อนุมัติแล้ว
            case TRIAGED -> b.addAll(approvedSelectionBlockers(car, ctx));
            // กติกาข้อ 15: ถ้าข้อมูลเปลี่ยนหลังอนุมัติ ต้องอนุมัติใหม่ก่อนเข้า Analyzing
            case ANALYZING -> b.addAll(approvedSelectionBlockers(car, ctx));
            // กติกาข้อ 2: ต้องมีสาเหตุที่ยืนยันแล้ว (ผ่านการตรวจหลักฐานและผู้อนุมัติ)
            case CAUSE_CONFIRMED -> {
                if (round.getCauses().stream().noneMatch(c -> c.getStatus() == CauseStatus.CONFIRMED)) {
                    b.add("ยังไม่มีสาเหตุที่ยืนยันแล้วในรอบวิเคราะห์ที่ " + round.getNumber()
                            + " (ต้องมีหลักฐานหรือผลทดสอบสมมติฐาน และผู้อนุมัติ)");
                }
                Optional<ProblemSelection> sel = round.latestSelection();
                if (sel.isPresent() && sel.get().status() != SelectionStatus.APPROVED) {
                    b.add("การคัดเลือกปัญหาของรอบนี้ยังไม่ได้รับอนุมัติ");
                }
            }
            // กติกาข้อ 3, 4: ต้องมีมาตรการและทุกมาตรการผูกสาเหตุที่ยืนยันแล้ว มี owner และ due date
            case ACTION_PLANNED -> {
                List<CorrectiveAction> actions = activeActions(car);
                if (actions.isEmpty()) {
                    b.add("ต้องมีมาตรการอย่างน้อย 1 รายการ");
                }
                actions.forEach(a -> b.addAll(actionBlockers(car, a, ctx, false)));
            }
            // อนุมัติมาตรการ: ผู้ทบทวน + กติกาข้อ 3, 4, 5
            case ACTION_APPROVED -> {
                requireReviewer(ctx, "อนุมัติมาตรการ", b);
                List<CorrectiveAction> actions = activeActions(car);
                if (actions.isEmpty()) {
                    b.add("ต้องมีมาตรการอย่างน้อย 1 รายการ");
                }
                actions.forEach(a -> b.addAll(actionBlockers(car, a, ctx, true)));
                if (ctx.actor() != null && actions.stream().anyMatch(a -> ctx.actor().id().equals(a.getOwnerId()))) {
                    w.add("ผู้อนุมัติเป็นผู้รับผิดชอบมาตรการบางรายการเอง");
                }
            }
            // กติกาข้อ 5: ต้องกำหนดเกณฑ์ KPI ก่อนเริ่มดำเนินการ
            case IN_PROGRESS -> activeActions(car).forEach(a -> {
                if (a.getKpi() == null || !a.getKpi().isComplete()) {
                    b.add("มาตรการ \"" + a.getTitle() + "\" ยังไม่ได้กำหนดเกณฑ์ผ่าน/ไม่ผ่านของ KPI");
                }
            });
            // ทุกมาตรการต้องดำเนินการเสร็จก่อนตรวจประสิทธิผล
            case EFFECTIVENESS_CHECK -> activeActions(car).forEach(a -> {
                if (a.getStatus() != ActionStatus.DONE && a.getStatus() != ActionStatus.VERIFIED_PASS) {
                    b.add("มาตรการ \"" + a.getTitle() + "\" ยังดำเนินการไม่เสร็จ");
                }
            });
            // กติกาข้อ 6: ปิดได้เมื่อทุกมาตรการผ่านการตรวจประสิทธิผลเท่านั้น
            case CLOSED -> {
                List<CorrectiveAction> actions = activeActions(car);
                if (actions.isEmpty()) {
                    b.add("ไม่มีมาตรการที่ผ่านการตรวจประสิทธิผล");
                }
                for (CorrectiveAction a : actions) {
                    Verdict v = latestVerdict(a);
                    if (v == Verdict.FAIL) {
                        b.add("มาตรการ \"" + a.getTitle()
                                + "\" ตรวจประสิทธิผลไม่ผ่าน ห้ามปิด CAR ให้ย้อนกลับไปวิเคราะห์ใหม่หรือวางแผนมาตรการใหม่");
                    } else if (v != Verdict.PASS) {
                        b.add("มาตรการ \"" + a.getTitle() + "\" ยังไม่ผ่านการตรวจประสิทธิผล (ดำเนินการเสร็จไม่เท่ากับตรวจผ่าน)");
                    }
                }
                if (isBlank(car.getLessonsLearned())) {
                    w.add("ยังไม่ได้บันทึกบทเรียน (Lessons Learned) — แนะนำให้บันทึกก่อนปิดเพื่อเก็บในคลังบทเรียน");
                }
            }
            default -> b.add(notInTable(car.getStatus(), target));
        }
    }

    /**
     * ตรวจเงื่อนไข Reopen: ผู้ทบทวน หลักฐาน และยังอยู่ในช่วงติดตาม.
     *
     * @param car     CAR
     * @param request คำขอ
     * @param ctx     บริบท
     * @param b       รายการ blockers ที่จะเติม
     */
    private static void reopenBlockers(Car car, TransitionRequest request, RuleContext ctx, List<String> b) {
        // Step 1: เฉพาะผู้ทบทวน
        requireReviewer(ctx, "Reopen", b);
        // Step 2: ต้องมีหลักฐานการเกิดซ้ำ
        if (request.evidence().isEmpty()) {
            b.add("ต้องแนบหลักฐานการเกิดซ้ำอย่างน้อย 1 รายการ");
        }
        // Step 3: ต้องยังอยู่ในช่วงติดตาม
        if (!isWithinFollowUp(car, ctx)) {
            b.add("พ้นช่วงติดตาม " + car.getFollowUpDays()
                    + " วันหลังปิดแล้ว ไม่สามารถ Reopen ได้ ให้สร้าง CAR ใหม่และผูก related CAR แทน");
        }
    }

    /**
     * ตรวจว่ายังอยู่ในช่วงติดตามหลังปิดหรือไม่.
     *
     * @param car CAR
     * @param ctx บริบท
     * @return true ถ้ายังอยู่ในช่วงติดตาม
     */
    public static boolean isWithinFollowUp(Car car, RuleContext ctx) {
        // Step 1: ต้องปิดแล้วและมีวันที่ปิด
        if (car.getClosedAt() == null) {
            return false;
        }
        // Step 2: วันปัจจุบันต้องไม่เกินวันปิด + ช่วงติดตาม
        LocalDate end = car.getClosedAt().toLocalDate().plusDays(car.getFollowUpDays());
        return !ctx.today().isAfter(end);
    }

    // ------------------------------------------------------------------------------------------------
    // การแก้ไขทั่วไป (กติกาข้อ 11)
    // ------------------------------------------------------------------------------------------------

    /**
     * ตรวจว่าแก้ไขข้อมูลทั่วไปของ CAR ได้หรือไม่ (Closed/Rejected อ่านอย่างเดียว, On Hold ต้องกลับมาก่อน).
     *
     * @param car CAR
     * @return ผลตรวจ
     */
    public static RuleResult canModify(Car car) {
        // Step 1: pattern matching ตามสถานะ
        return switch (car.getStatus()) {
            case CLOSED -> RuleResult.blocked(
                    "CAR ที่ปิดแล้วเป็นแบบอ่านอย่างเดียว แก้ไขไม่ได้ (ยกเว้นบันทึกผลติดตามการเกิดซ้ำและ Reopen)");
            case REJECTED -> RuleResult.blocked("CAR ที่ไม่รับดำเนินการเป็นสถานะสิ้นสุด แก้ไขไม่ได้ หากต้องวิเคราะห์ใหม่ให้สร้าง CAR ใหม่และผูก related CAR");
            case ON_HOLD -> RuleResult.blocked("CAR นี้พักอยู่ (On Hold) กรุณากลับมาดำเนินการต่อก่อนแก้ไข");
            default -> RuleResult.ok();
        };
    }

    /**
     * ตรวจว่าบันทึกผลติดตามการเกิดซ้ำได้หรือไม่ (ข้อยกเว้นของ CAR ที่ปิดแล้ว).
     *
     * @param car CAR
     * @param ctx บริบท
     * @return ผลตรวจ
     */
    public static RuleResult canRecordRecurrence(Car car, RuleContext ctx) {
        // Step 1: ต้องปิดแล้ว
        if (car.getStatus() != CLOSED) {
            return RuleResult.blocked("บันทึกผลติดตามการเกิดซ้ำได้เฉพาะ CAR ที่ปิดแล้ว");
        }
        // Step 2: ต้องอยู่ในช่วงติดตาม
        if (!isWithinFollowUp(car, ctx)) {
            return RuleResult.blocked("พ้นช่วงติดตาม " + car.getFollowUpDays() + " วันหลังปิดแล้ว");
        }
        return ctx.actor() == null ? RuleResult.blocked(NO_ACTOR) : RuleResult.ok();
    }

    // ------------------------------------------------------------------------------------------------
    // คัดเลือกปัญหา (กติกาข้อ 13–16)
    // ------------------------------------------------------------------------------------------------

    /**
     * บทบาทผู้อนุมัติการคัดเลือกปัญหาตามระดับ CAR.
     *
     * @param level ระดับ CAR
     * @return EPG สำหรับ Organization, PM สำหรับ Project
     */
    public static Role requiredApproverRole(CarLevel level) {
        return switch (level) {
            case ORGANIZATION -> Role.EPG;
            case PROJECT -> Role.PM;
        };
    }

    /**
     * ตรวจว่าแก้ ProblemCandidate (เพิ่ม/ลบ/แก้) ได้หรือไม่ (กติกาข้อ 15).
     *
     * @param car CAR
     * @return ผลตรวจ
     */
    public static RuleResult canEditCandidates(Car car) {
        // Step 1: ตรวจกติกาการแก้ไขทั่วไป
        RuleResult modify = canModify(car);
        if (!modify.allowed()) {
            return modify;
        }
        // Step 2: ก่อน Analyzing แก้ได้ (ระบบจะเปลี่ยนการอนุมัติเดิมเป็น "ข้อมูลเปลี่ยนหลังอนุมัติ")
        if (car.getStatus().isBeforeAnalyzing()) {
            return RuleResult.ok();
        }
        // Step 3: ใน Analyzing แก้ได้เฉพาะรอบใหม่ที่เปิดให้คัดเลือกปัญหาใหม่ (ยังไม่อนุมัติ)
        AnalysisRound round = car.currentRound();
        boolean reselecting = car.getStatus() == ANALYZING && round.latestSelection()
                .map(s -> s.status() != SelectionStatus.APPROVED).orElse(true);
        if (reselecting) {
            return RuleResult.ok();
        }
        return RuleResult.blocked("หลังเข้าสถานะ \"กำลังวิเคราะห์\" แล้ว ตัวเลือกปัญหาถูกล็อก หากต้องเปลี่ยนให้เปิดรอบวิเคราะห์ใหม่ (เลือกปัญหาใหม่)");
    }

    /**
     * ตรวจว่าอนุมัติการคัดเลือกปัญหาได้หรือไม่ (กติกาข้อ 13) พร้อมคำเตือนตามกติกาข้อ 14 และ 16.
     *
     * @param car          CAR
     * @param selection    การคัดเลือกที่จะอนุมัติ
     * @param approver     ผู้อนุมัติ (ผู้กระทำ)
     * @param approvedDate วันที่อนุมัติ
     * @param ctx          บริบท
     * @return ผลตรวจ
     */
    public static RuleResult canApproveSelection(Car car, ProblemSelection selection, User approver,
                                                 LocalDate approvedDate, RuleContext ctx) {
        List<String> b = new ArrayList<>();
        // Step 1: แก้ไขได้หรือไม่ และสถานะต้องอยู่ช่วงคัดเลือกปัญหา
        b.addAll(canModify(car).blockers());
        boolean phaseOk = car.getStatus() == DRAFT || car.getStatus() == SUBMITTED || car.getStatus() == TRIAGED
                || (car.getStatus() == ANALYZING && canEditCandidates(car).allowed());
        if (!phaseOk && b.isEmpty()) {
            b.add("อนุมัติการคัดเลือกปัญหาได้เฉพาะก่อนเข้าสถานะกำลังวิเคราะห์ หรือในรอบวิเคราะห์ใหม่ที่เปิดให้เลือกปัญหาใหม่");
        }
        // Step 2: เนื้อหาการคัดเลือก
        b.addAll(selectionContentBlockers(car, selection));
        // Step 3: ผู้อนุมัติต้องมีบทบาทตรงกับระดับ CAR
        b.addAll(approverBlockers(car, approver));
        // Step 4: วันที่อนุมัติ
        if (approvedDate == null) {
            b.add("ต้องระบุวันที่อนุมัติ");
        } else if (approvedDate.isAfter(ctx.today())) {
            b.add("วันที่อนุมัติต้องไม่เป็นวันในอนาคต");
        }
        // Step 5: คำเตือน (ไม่บล็อก)
        return RuleResult.of(b, selectionWarnings(car, selection, approver == null ? null : approver.id()));
    }

    /**
     * ตรวจเนื้อหาของการคัดเลือก: เลือกอย่างน้อย 1 รายการ ตัวเลือกมีอยู่จริง และมีเหตุผล.
     *
     * @param car       CAR
     * @param selection การคัดเลือก
     * @return blockers
     */
    public static List<String> selectionContentBlockers(Car car, ProblemSelection selection) {
        List<String> b = new ArrayList<>();
        // Step 1: ต้องมีการคัดเลือก
        if (selection == null) {
            b.add("ยังไม่ได้บันทึกการคัดเลือกปัญหา");
            return b;
        }
        // Step 2: ต้องเลือกอย่างน้อย 1 รายการ และทุกรายการต้องมีอยู่
        if (selection.selectedCandidateIds().isEmpty()) {
            b.add("ต้องเลือกปัญหาอย่างน้อย 1 รายการ");
        }
        Set<String> ids = new java.util.HashSet<>(car.currentRound().getProblemCandidates().stream()
                .map(ProblemCandidate::id).toList());
        if (selection.selectedCandidateIds().stream().anyMatch(id -> !ids.contains(id))) {
            b.add("มีปัญหาที่เลือกซึ่งไม่อยู่ในรายการตัวเลือกแล้ว กรุณาเลือกใหม่");
        }
        // Step 3: ต้องมีเหตุผลการตัดสินใจเลือก
        if (isBlank(selection.rationale())) {
            b.add("ต้องระบุเหตุผลการตัดสินใจเลือก");
        }
        return b;
    }

    /**
     * ตรวจผู้อนุมัติการคัดเลือก: ต้องมีบทบาทตรงกับระดับ CAR (Organization → EPG, Project → PM).
     *
     * @param car      CAR
     * @param approver ผู้อนุมัติ
     * @return blockers
     */
    public static List<String> approverBlockers(Car car, User approver) {
        // Step 1: ต้องมีผู้อนุมัติ
        if (approver == null) {
            return List.of("ต้องมีผู้อนุมัติ");
        }
        if (car.getCarLevel() == null) {
            return List.of("ต้องระบุระดับ CAR ก่อนอนุมัติ");
        }
        // Step 2: ตรวจบทบาทตามระดับ CAR
        Role required = requiredApproverRole(car.getCarLevel());
        if (!approver.hasRole(required)) {
            return List.of("CAR " + car.getCarLevel().thaiLabel() + " ต้องอนุมัติโดยผู้มีบทบาท " + required.name()
                    + " แต่ " + approver.name() + " ไม่มีบทบาทนี้");
        }
        return List.of();
    }

    /**
     * ตรวจว่ารอบปัจจุบันมี ProblemSelection ที่อนุมัติถูกต้องครบ (ใช้ตอน Submitted → Triaged และ Triaged → Analyzing).
     *
     * @param car CAR
     * @param ctx บริบท
     * @return blockers
     */
    public static List<String> approvedSelectionBlockers(Car car, RuleContext ctx) {
        List<String> b = new ArrayList<>();
        // Step 1: ต้องมี revision ล่าสุดที่อนุมัติแล้ว
        Optional<ProblemSelection> latest = car.currentRound().latestSelection();
        if (latest.isEmpty()) {
            b.add("ยังไม่มีการคัดเลือกปัญหา (ProblemSelection) ที่อนุมัติแล้ว");
            return b;
        }
        ProblemSelection s = latest.get();
        if (s.status() == SelectionStatus.CHANGED_AFTER_APPROVAL) {
            b.add("ข้อมูลตัวเลือกปัญหาเปลี่ยนหลังอนุมัติ ต้องอนุมัติการคัดเลือกปัญหาใหม่");
        } else if (s.status() != SelectionStatus.APPROVED) {
            b.add("การคัดเลือกปัญหายังรออนุมัติ");
        }
        // Step 2: ตรวจเนื้อหาและผู้อนุมัติซ้ำอีกครั้ง (ป้องกันข้อมูลถูกแก้จากที่อื่น)
        b.addAll(selectionContentBlockers(car, s));
        if (s.status() == SelectionStatus.APPROVED) {
            b.addAll(approverBlockers(car, ctx.user(s.approvedBy()).orElse(null)));
            if (s.approvedDate() == null) {
                b.add("ต้องมีวันที่อนุมัติการคัดเลือกปัญหา");
            }
        }
        return b;
    }

    /**
     * คำเตือนของการคัดเลือก: เลือกรายการที่ไม่ใช่อันดับสูงสุดใน Pareto (ข้อ 14) และผู้อนุมัติคนเดียวกับ
     * carOwner หรือผู้รายงาน (ข้อ 16). ไม่บล็อก.
     *
     * @param car        CAR
     * @param selection  การคัดเลือก
     * @param approverId รหัสผู้อนุมัติ (อาจเป็น null)
     * @return คำเตือนภาษาไทย
     */
    public static List<String> selectionWarnings(Car car, ProblemSelection selection, String approverId) {
        List<String> w = new ArrayList<>();
        if (selection == null) {
            return w;
        }
        // Step 1: หาอันดับใน Pareto
        List<ParetoRow> rows = ParetoCalculator.compute(paretoInputs(car.currentRound())).rows();
        int k = selection.selectedCandidateIds().size();
        // Step 2: รายการที่เลือกแต่อันดับเกินจำนวนที่เลือก แปลว่าข้ามรายการอันดับสูงกว่า
        for (ParetoRow r : rows) {
            if (selection.selectedCandidateIds().contains(r.id()) && r.rank() > k) {
                w.add("เลือก \"" + r.category() + "\" ซึ่งเป็นอันดับ " + r.rank()
                        + " ใน Pareto แทนรายการอันดับสูงกว่า — ตรวจสอบว่าเหตุผลการตัดสินใจครอบคลุม");
            }
        }
        // Step 3: ผู้อนุมัติคนเดียวกับ carOwner หรือผู้รายงาน
        if (approverId != null && approverId.equals(car.getCarOwnerId())) {
            w.add("ผู้อนุมัติเป็นคนเดียวกับเจ้าของ CAR (CAR Owner)");
        }
        if (approverId != null && approverId.equals(car.getReporterId())) {
            w.add("ผู้อนุมัติเป็นคนเดียวกับผู้รายงาน");
        }
        return w;
    }

    /**
     * แปลง ProblemCandidate ของรอบเป็นข้อมูลนำเข้า Pareto.
     *
     * @param round รอบวิเคราะห์
     * @return รายการนำเข้า
     */
    public static List<ParetoInput> paretoInputs(AnalysisRound round) {
        return round.getProblemCandidates().stream()
                .map(c -> new ParetoInput(c.id(), c.no(), c.category(), c.frequency(), c.weight())).toList();
    }

    // ------------------------------------------------------------------------------------------------
    // สาเหตุ (กติกาข้อ 2, 8, 12)
    // ------------------------------------------------------------------------------------------------

    /**
     * ตรวจว่าสาเหตุมีหลักฐานเพียงพอสำหรับขอยืนยันหรือไม่ (ยังไม่ตรวจผู้อนุมัติ).
     *
     * @param car   CAR
     * @param cause สาเหตุ
     * @param ctx   บริบท
     * @return ผลตรวจ
     */
    public static RuleResult causeEvidenceCheck(Car car, Cause cause, RuleContext ctx) {
        List<String> b = new ArrayList<>(canModify(car).blockers());
        // Step 1: ต้องอยู่ในสถานะกำลังวิเคราะห์ และสาเหตุอยู่ในรอบปัจจุบัน
        if (car.getStatus() != ANALYZING) {
            b.add("ยืนยันสาเหตุได้เฉพาะสถานะ \"กำลังวิเคราะห์\"");
        }
        if (car.currentRound().getCauses().stream().noneMatch(c -> c.getId().equals(cause.getId()))) {
            b.add("สาเหตุนี้ไม่อยู่ในรอบวิเคราะห์ปัจจุบัน");
        }
        // Step 2: ต้องมีหลักฐาน
        List<AnalysisArtifact> linked = linkedAnalyses(car, cause);
        if (cause.getEvidence().isEmpty() && linked.isEmpty()) {
            b.add("ยังไม่มีหลักฐานหรือผลทดสอบสมมติฐานของสาเหตุนี้");
        }
        // Step 3: ต้องมีวิธีที่ไม่ใช่การระดมความคิดอย่างน้อย 1 วิธี
        List<AnalysisMethod> methods = cause.getMethodIds().stream().map(ctx::method)
                .flatMap(Optional::stream).toList();
        if (methods.isEmpty()) {
            b.add("ยังไม่ได้เลือกวิธีวิเคราะห์ของสาเหตุนี้");
        } else if (methods.stream().allMatch(AnalysisMethod::brainstorming)) {
            b.add("วิธีที่ใช้เป็นการระดมความคิดอย่างเดียว ("
                    + String.join(", ", methods.stream().map(AnalysisMethod::name).toList())
                    + ") ไม่นับเป็นหลักฐานยืนยันสาเหตุ ต้องมีหลักฐานข้อมูลหรือผลทดสอบสมมติฐานเพิ่ม");
        }
        // Step 4: ทุกวิธีต้องแนบผลเป็น Evidence
        for (AnalysisMethod m : methods) {
            boolean hasResult = cause.getEvidence().stream().anyMatch(e -> m.id().equals(e.methodId()))
                    || linked.stream().anyMatch(a -> m.id().equals(a.methodId()));
            if (!hasResult) {
                b.add("วิธี \"" + m.name() + "\" ยังไม่ได้แนบผลเป็นหลักฐาน");
            }
        }
        // Step 5: คะแนนความมั่นใจต้องมีเหตุผล (กติกาข้อ 8)
        if (cause.getConfidence() != null && isBlank(cause.getConfidenceRationale())) {
            b.add("ระบุระดับความมั่นใจแล้วต้องมีเหตุผลประกอบ");
        }
        return RuleResult.of(b, List.of());
    }

    /**
     * ตรวจว่าผู้อนุมัติยืนยันสาเหตุได้หรือไม่ (กติกาข้อ 2) — ผู้อนุมัติเป็นคนเดียวกับผู้วิเคราะห์ให้เตือน.
     *
     * @param car      CAR
     * @param cause    สาเหตุ
     * @param approver ผู้อนุมัติ
     * @param ctx      บริบท
     * @return ผลตรวจ
     */
    public static RuleResult canConfirmCause(Car car, Cause cause, User approver, RuleContext ctx) {
        // Step 1: ตรวจหลักฐาน
        RuleResult evidence = causeEvidenceCheck(car, cause, ctx);
        List<String> b = new ArrayList<>(evidence.blockers());
        List<String> w = new ArrayList<>();
        // Step 2: ต้องมีผู้อนุมัติที่เป็นผู้ทบทวน
        if (approver == null) {
            b.add("ต้องมีผู้อนุมัติ");
        } else if (!approver.isReviewer()) {
            b.add("ผู้อนุมัติยืนยันสาเหตุต้องมีบทบาทผู้ทบทวน (Reviewer/EPG/PM)");
        } else if (approver.id().equals(cause.getAnalystId())) {
            // Step 3: คำเตือนเมื่อเป็นคนเดียวกับผู้วิเคราะห์ (ไม่บล็อก)
            w.add("ผู้อนุมัติเป็นคนเดียวกับผู้วิเคราะห์สาเหตุนี้");
        }
        return RuleResult.of(b, w);
    }

    /**
     * คืนผลวิเคราะห์ที่ผูกกับสาเหตุ.
     *
     * @param car   CAR
     * @param cause สาเหตุ
     * @return ผลวิเคราะห์ที่เกี่ยวข้อง
     */
    public static List<AnalysisArtifact> linkedAnalyses(Car car, Cause cause) {
        // Step 1: ผลวิเคราะห์ที่สาเหตุอ้างถึง หรือที่อ้างถึงสาเหตุ
        return car.currentRound().getAnalyses().stream()
                .filter(a -> cause.getAnalysisIds().contains(a.id()) || a.causeIds().contains(cause.getId()))
                .toList();
    }

    // ------------------------------------------------------------------------------------------------
    // มาตรการและการตรวจประสิทธิผล (กติกาข้อ 3–6, 12)
    // ------------------------------------------------------------------------------------------------

    /**
     * ตรวจว่าสร้าง/แก้มาตรการได้ในสถานะปัจจุบันหรือไม่.
     *
     * @param car CAR
     * @return ผลตรวจ
     */
    public static RuleResult canPlanActions(Car car) {
        // Step 1: ตรวจกติกาการแก้ไขทั่วไป
        RuleResult modify = canModify(car);
        if (!modify.allowed()) {
            return modify;
        }
        // Step 2: วางแผนได้เฉพาะหลังยืนยันสาเหตุ และก่อนอนุมัติมาตรการ
        if (car.getStatus() != CAUSE_CONFIRMED && car.getStatus() != ACTION_PLANNED) {
            return RuleResult.blocked("สร้างหรือแก้มาตรการได้เฉพาะสถานะ \"ยืนยันสาเหตุแล้ว\" หรือ \"วางแผนมาตรการแล้ว\"");
        }
        return RuleResult.ok();
    }

    /**
     * ตรวจความครบถ้วนของมาตรการหนึ่งรายการ.
     *
     * @param car        CAR
     * @param action     มาตรการ
     * @param ctx        บริบท
     * @param requireKpi บังคับเกณฑ์ KPI ด้วยหรือไม่ (ก่อนอนุมัติ/เริ่มดำเนินการ)
     * @return blockers
     */
    public static List<String> actionBlockers(Car car, CorrectiveAction action, RuleContext ctx, boolean requireKpi) {
        List<String> b = new ArrayList<>();
        String name = isBlank(action.getTitle()) ? "(ไม่มีชื่อ)" : action.getTitle();
        // Step 1: กติกาข้อ 3 ต้องผูกกับสาเหตุที่ยืนยันแล้วในรอบปัจจุบัน
        Optional<Cause> cause = car.currentRound().getCauses().stream()
                .filter(c -> c.getId().equals(action.getCauseId())).findFirst();
        if (action.getCauseId() == null || cause.isEmpty()) {
            b.add("มาตรการ \"" + name + "\" ต้องผูกกับสาเหตุที่ยืนยันแล้ว");
        } else if (cause.get().getStatus() != CauseStatus.CONFIRMED) {
            b.add("มาตรการ \"" + name + "\" ผูกกับสาเหตุที่ยังไม่ได้ยืนยัน");
        }
        // Step 2: กติกาข้อ 4 ต้องมี owner และ due date
        if (ctx.user(action.getOwnerId()).isEmpty()) {
            b.add("มาตรการ \"" + name + "\" ต้องมีผู้รับผิดชอบ (owner)");
        }
        if (action.getDueDate() == null) {
            b.add("มาตรการ \"" + name + "\" ต้องมีวันครบกำหนด (due date)");
        }
        // Step 3: กติกาข้อ 5 เกณฑ์ KPI
        if (requireKpi && (action.getKpi() == null || !action.getKpi().isComplete())) {
            b.add("มาตรการ \"" + name + "\" ยังไม่ได้กำหนดเกณฑ์ผ่าน/ไม่ผ่านของ KPI");
        }
        return b;
    }

    /**
     * ตรวจว่าบันทึกผลตรวจประสิทธิผลได้หรือไม่ (กติกาข้อ 12: ขนาดตัวอย่าง แหล่งข้อมูล นิยามเดียวกัน).
     *
     * @param car            CAR
     * @param action         มาตรการ
     * @param sampleSize     ขนาดตัวอย่าง
     * @param dataSource     แหล่งข้อมูล
     * @param sameDefinition ใช้นิยามเดียวกันก่อน–หลัง
     * @param ctx            บริบท
     * @return ผลตรวจพร้อมคำเตือน (ตัวอย่างน้อย)
     */
    public static RuleResult canRecordEffectiveness(Car car, CorrectiveAction action, int sampleSize,
                                                    String dataSource, boolean sameDefinition, RuleContext ctx) {
        List<String> b = new ArrayList<>(canModify(car).blockers());
        List<String> w = new ArrayList<>();
        // Step 1: สถานะ CAR และมาตรการ
        if (car.getStatus() != EFFECTIVENESS_CHECK) {
            b.add("บันทึกผลตรวจประสิทธิผลได้เฉพาะสถานะ \"ตรวจประสิทธิผล\"");
        }
        if (action.getStatus() != ActionStatus.DONE && action.getStatus() != ActionStatus.VERIFIED_FAIL) {
            b.add("มาตรการต้องดำเนินการเสร็จก่อนจึงตรวจประสิทธิผลได้");
        }
        if (action.latestCheck().map(c -> c.verdict() == Verdict.PENDING).orElse(false)) {
            b.add("มีผลตรวจที่รอผู้ทบทวนอยู่แล้ว");
        }
        // Step 2: ข้อมูลประกอบตามกติกาข้อ 12
        if (sampleSize <= 0) {
            b.add("ต้องระบุขนาดตัวอย่าง");
        }
        if (isBlank(dataSource)) {
            b.add("ต้องระบุแหล่งข้อมูล");
        }
        if (!sameDefinition) {
            b.add("ต้องยืนยันว่าใช้นิยามตัวชี้วัดเดียวกันกับก่อนดำเนินการ");
        }
        if (action.getKpi() == null || !action.getKpi().isComplete()) {
            b.add("มาตรการยังไม่มีเกณฑ์ KPI");
        }
        // Step 3: เตือนเมื่อตัวอย่างน้อย
        int min = action.getKpi() != null && action.getKpi().minSampleSize() != null
                ? action.getKpi().minSampleSize() : ctx.settings().getMinSampleSizeWarning();
        if (sampleSize > 0 && sampleSize < min) {
            w.add("ขนาดตัวอย่าง (" + sampleSize + ") น้อยกว่าที่แนะนำ (" + min + ") ผลอาจไม่น่าเชื่อถือ");
        }
        if (ctx.actor() == null) {
            b.add(NO_ACTOR);
        }
        return RuleResult.of(b, w);
    }

    /**
     * ตรวจว่าผู้ทบทวนตัดสินผลตรวจประสิทธิผลได้หรือไม่.
     *
     * @param car      CAR
     * @param check    ผลตรวจ
     * @param reviewer ผู้ทบทวน
     * @return ผลตรวจ
     */
    public static RuleResult canReviewEffectiveness(Car car, EffectivenessCheck check, User reviewer) {
        List<String> b = new ArrayList<>(canModify(car).blockers());
        List<String> w = new ArrayList<>();
        // Step 1: สถานะและผลตรวจต้องรอทบทวน
        if (car.getStatus() != EFFECTIVENESS_CHECK) {
            b.add("ตัดสินผลตรวจได้เฉพาะสถานะ \"ตรวจประสิทธิผล\"");
        }
        if (check.verdict() != Verdict.PENDING) {
            b.add("ผลตรวจนี้ได้รับการตัดสินแล้ว");
        }
        // Step 2: ผู้ทบทวน
        if (reviewer == null) {
            b.add(NO_ACTOR);
        } else if (!reviewer.isReviewer()) {
            b.add("ผู้ตัดสินผลตรวจประสิทธิผลต้องมีบทบาทผู้ทบทวน (Reviewer/EPG/PM)");
        } else if (reviewer.id().equals(check.recordedBy())) {
            w.add("ผู้ทบทวนเป็นคนเดียวกับผู้บันทึกผลตรวจ");
        }
        return RuleResult.of(b, w);
    }

    /**
     * คืนมาตรการที่มีผลของรอบปัจจุบัน.
     *
     * @param car CAR
     * @return มาตรการที่มีผล
     */
    public static List<CorrectiveAction> activeActions(Car car) {
        return car.currentRound().activeActions();
    }

    /**
     * คำตัดสินล่าสุดของมาตรการ.
     *
     * @param action มาตรการ
     * @return คำตัดสินล่าสุด หรือ null ถ้ายังไม่มีผลตรวจ
     */
    public static Verdict latestVerdict(CorrectiveAction action) {
        return action.latestCheck().map(EffectivenessCheck::verdict).orElse(null);
    }

    // ------------------------------------------------------------------------------------------------
    // ตัวช่วย
    // ------------------------------------------------------------------------------------------------

    /**
     * บังคับว่าผู้กระทำต้องเป็นผู้ทบทวน.
     *
     * @param ctx    บริบท
     * @param action ชื่อการกระทำสำหรับข้อความ
     * @param b      รายการ blockers ที่จะเติม
     */
    private static void requireReviewer(RuleContext ctx, String action, List<String> b) {
        if (ctx.actor() != null && !ctx.actor().isReviewer()) {
            b.add(action + " ทำได้โดยผู้ทบทวน (Reviewer/EPG/PM) เท่านั้น ผู้ใช้ปัจจุบัน " + ctx.actor().name()
                    + " ไม่มีบทบาทนี้");
        }
    }

    /**
     * ข้อความเมื่อการย้ายสถานะไม่อยู่ในตาราง.
     *
     * @param from ต้นทาง
     * @param to   ปลายทาง
     * @return ข้อความภาษาไทย
     */
    private static String notInTable(CarStatus from, CarStatus to) {
        // Step 1: ข้อความเฉพาะสำหรับกรณีที่พบบ่อย
        if (to == REJECTED) {
            return "ไม่รับดำเนินการ (Reject) ได้เฉพาะจากสถานะ \"ส่งแล้ว\" หรือ \"คัดกรองแล้ว\" แต่ปัจจุบันเป็น \""
                    + from.thaiLabel() + "\"";
        }
        if (from == REJECTED) {
            return "CAR ที่ไม่รับดำเนินการเป็นสถานะสิ้นสุด หากต้องการวิเคราะห์ใหม่ให้สร้าง CAR ใหม่และผูก related CAR";
        }
        if (to == ON_HOLD) {
            return "พักไว้ (On Hold) ได้เฉพาะสถานะ \"ส่งแล้ว\" ถึง \"ตรวจประสิทธิผล\"";
        }
        return "ไม่อนุญาตให้ย้ายจากสถานะ \"" + from.thaiLabel() + "\" ไป \"" + to.thaiLabel() + "\" ตาม workflow";
    }

    /**
     * ชื่อภาษาไทยของชนิดการย้าย.
     *
     * @param kind ชนิด
     * @return ชื่อภาษาไทย
     */
    public static String kindLabel(TransitionKind kind) {
        return switch (kind) {
            case FORWARD -> "เปลี่ยนสถานะ";
            case REJECT -> "ไม่รับดำเนินการ (Reject)";
            case HOLD -> "พักไว้ (On Hold)";
            case RESUME -> "กลับมาดำเนินการต่อ";
            case REOPEN -> "เปิดใหม่ (Reopen)";
            case REANALYZE -> "ย้อนกลับไปวิเคราะห์ใหม่";
            case REPLAN -> "ย้อนกลับไปวางแผนมาตรการใหม่";
        };
    }

    /**
     * ตรวจข้อความว่าง.
     *
     * @param s ข้อความ
     * @return true ถ้า null หรือมีแต่ช่องว่าง
     */
    static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    /**
     * เปรียบเทียบรหัสแบบปลอดภัยจาก null.
     *
     * @param a ค่าแรก
     * @param b ค่าที่สอง
     * @return true ถ้าเท่ากัน
     */
    static boolean same(String a, String b) {
        return Objects.equals(a, b);
    }
}
