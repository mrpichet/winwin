package com.example.car.domain.rules;

import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CauseStatus;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.Evidence;
import com.example.car.domain.model.HoldInfo;
import com.example.car.domain.model.ProblemCollection;
import com.example.car.domain.model.SelectionStatus;
import com.example.car.domain.model.Verdict;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.LocalDate;
import java.util.List;

import static com.example.car.domain.rules.Fixtures.ANALYST;
import static com.example.car.domain.rules.Fixtures.EPG;
import static com.example.car.domain.rules.Fixtures.NOW;
import static com.example.car.domain.rules.Fixtures.OWNER;
import static com.example.car.domain.rules.Fixtures.PM;
import static com.example.car.domain.rules.Fixtures.REPORTER;
import static com.example.car.domain.rules.Fixtures.action;
import static com.example.car.domain.rules.Fixtures.car;
import static com.example.car.domain.rules.Fixtures.check;
import static com.example.car.domain.rules.Fixtures.confirmedCause;
import static com.example.car.domain.rules.Fixtures.ctx;
import static com.example.car.domain.rules.Fixtures.selection;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบ Rules Engine: ทุกกติกาธุรกิจและกรณีที่ถูกบล็อก (blockers เป็นภาษาไทย).
 */
class CarRulesTest {

    /**
     * ตรวจว่า blockers มีข้อความที่มีคำที่กำหนด.
     *
     * @param r    ผลการตรวจ
     * @param part ส่วนของข้อความ
     */
    private static void assertBlockedWith(RuleResult r, String part) {
        // Step 1: ต้องไม่อนุญาต และต้องมีข้อความที่ตรง
        assertFalse(r.allowed(), "ควรถูกบล็อก");
        assertTrue(r.blockers().stream().anyMatch(b -> b.contains(part)),
                () -> "ไม่พบ blocker ที่มี \"" + part + "\" ใน " + r.blockers());
    }

    /**
     * ทดสอบตาราง state machine (กติกาข้อ 11).
     */
    @Nested
    @DisplayName("State machine")
    class StateMachine {

        /**
         * ร่างส่งได้อย่างเดียว ข้ามขั้นไม่ได้.
         */
        @Test
        void draftCannotSkip() {
            // Step 1: DRAFT → ANALYZING ไม่อยู่ในตาราง
            assertBlockedWith(CarRules.canTransition(car(CarStatus.DRAFT), CarStatus.ANALYZING), "ไม่อนุญาตให้ย้าย");
            assertTrue(CarRules.canTransition(car(CarStatus.DRAFT), CarStatus.SUBMITTED).allowed());
        }

        /**
         * Reject ได้เฉพาะ Submitted/Triaged.
         *
         * @param from สถานะต้นทาง
         */
        @ParameterizedTest
        @EnumSource(value = CarStatus.class, names = {"DRAFT", "ANALYZING", "CAUSE_CONFIRMED", "ACTION_PLANNED",
                "IN_PROGRESS", "EFFECTIVENESS_CHECK", "CLOSED"})
        void rejectOnlyFromSubmittedOrTriaged(CarStatus from) {
            // Step 1: สถานะอื่นต้องไม่มี REJECTED
            assertFalse(CarStateMachine.allowedTargets(car(from)).contains(CarStatus.REJECTED));
        }

        /**
         * Rejected เป็นสถานะสิ้นสุด.
         */
        @Test
        void rejectedIsTerminal() {
            // Step 1: ไม่มีปลายทาง
            assertTrue(CarStateMachine.allowedTargets(car(CarStatus.REJECTED)).isEmpty());
        }

        /**
         * On Hold กลับได้เฉพาะสถานะก่อนหน้า.
         */
        @Test
        void resumeOnlyToPrevious() {
            // Step 1: พักจาก ACTION_PLANNED
            Car c = car(CarStatus.ON_HOLD);
            c.setPreviousStatus(CarStatus.ACTION_PLANNED);
            // Step 2: ตรวจ
            assertEquals(java.util.Set.of(CarStatus.ACTION_PLANNED), CarStateMachine.allowedTargets(c));
        }

        /**
         * ตรวจไม่ผ่านย้อนได้เฉพาะ Analyzing / Action Planned.
         */
        @Test
        void effectivenessBackTargets() {
            // Step 1: ตรวจชุดปลายทาง
            var targets = CarStateMachine.allowedTargets(car(CarStatus.EFFECTIVENESS_CHECK));
            assertTrue(targets.containsAll(List.of(CarStatus.ANALYZING, CarStatus.ACTION_PLANNED, CarStatus.CLOSED)));
            assertFalse(targets.contains(CarStatus.CAUSE_CONFIRMED));
        }
    }

    /**
     * กติกาข้อ 1: ส่ง CAR ต้องมี problem statement และหลักฐาน.
     */
    @Test
    @DisplayName("ข้อ 1: ส่งต้องมี problem statement และหลักฐาน")
    void rule1SubmitNeedsStatementAndEvidence() {
        // Step 1: ลบ statement และหลักฐาน
        Car c = car(CarStatus.DRAFT);
        c.setProblemCollection(ProblemCollection.empty());
        c.getEvidence().clear();
        RuleResult r = CarRules.canTransition(c, TransitionRequest.to(CarStatus.SUBMITTED), ctx(REPORTER));
        // Step 2: ต้องมี blocker ทั้งสอง
        assertBlockedWith(r, "problem statement");
        assertBlockedWith(r, "หลักฐาน");
        // Step 3: ข้อมูลครบแล้วผ่าน
        assertTrue(CarRules.canTransition(car(CarStatus.DRAFT), TransitionRequest.to(CarStatus.SUBMITTED),
                ctx(REPORTER)).allowed());
    }

    /**
     * ต้องเลือกผู้กระทำก่อนเสมอ.
     */
    @Test
    @DisplayName("ไม่มีผู้กระทำ ถูกบล็อก")
    void noActor() {
        // Step 1: actor null
        assertBlockedWith(CarRules.canTransition(car(CarStatus.DRAFT), TransitionRequest.to(CarStatus.SUBMITTED),
                ctx(null)), "ทำงานในนามของ");
    }

    /**
     * กติกาข้อ 13: Triaged ต้องมีการคัดเลือกปัญหาที่อนุมัติแล้วโดยผู้อนุมัติตามระดับ.
     */
    @Test
    @DisplayName("ข้อ 13: Triaged ต้องมี ProblemSelection ที่อนุมัติแล้ว")
    void rule13TriageNeedsApprovedSelection() {
        // Step 1: ไม่มี selection
        Car c = car(CarStatus.SUBMITTED);
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.TRIAGED), ctx(EPG)),
                "ยังไม่มีการคัดเลือกปัญหา");
        // Step 2: รออนุมัติ
        c.currentRound().getSelectionHistory().add(selection(List.of("pc1"), SelectionStatus.PENDING, null));
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.TRIAGED), ctx(EPG)), "รออนุมัติ");
        // Step 3: อนุมัติโดยผู้ที่ไม่ใช่ EPG (ระดับองค์กร) ถูกบล็อก
        c.currentRound().getSelectionHistory().set(0, selection(List.of("pc1"), SelectionStatus.APPROVED, PM.id()));
        assertFalse(CarRules.canTransition(c, TransitionRequest.to(CarStatus.TRIAGED), ctx(EPG)).allowed());
        // Step 4: อนุมัติโดย EPG ผ่าน
        c.currentRound().getSelectionHistory().set(0, selection(List.of("pc1"), SelectionStatus.APPROVED, EPG.id()));
        assertTrue(CarRules.canTransition(c, TransitionRequest.to(CarStatus.TRIAGED), ctx(EPG)).allowed());
    }

    /**
     * กติกาข้อ 15: ข้อมูลเปลี่ยนหลังอนุมัติ ต้องอนุมัติใหม่ก่อน Analyzing.
     */
    @Test
    @DisplayName("ข้อ 15: เปลี่ยนหลังอนุมัติ ห้ามเข้า Analyzing")
    void rule15ChangedAfterApproval() {
        // Step 1: selection สถานะ CHANGED_AFTER_APPROVAL
        Car c = car(CarStatus.TRIAGED);
        c.currentRound().getSelectionHistory().add(
                selection(List.of("pc1"), SelectionStatus.CHANGED_AFTER_APPROVAL, EPG.id()));
        // Step 2: ตรวจ
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.ANALYZING), ctx(EPG)),
                "เปลี่ยนหลังอนุมัติ");
        // Step 3: หลังเข้า Analyzing แล้วแก้ candidate ไม่ได้
        Car analyzing = car(CarStatus.ANALYZING);
        analyzing.currentRound().getSelectionHistory().add(
                selection(List.of("pc1"), SelectionStatus.APPROVED, EPG.id()));
        assertBlockedWith(CarRules.canEditCandidates(analyzing), "รอบวิเคราะห์ใหม่");
        // Step 4: รอบใหม่ที่ยังไม่อนุมัติ (เลือกปัญหาใหม่) แก้ได้
        analyzing.currentRound().getSelectionHistory().clear();
        assertTrue(CarRules.canEditCandidates(analyzing).allowed());
    }

    /**
     * กติกาข้อ 14 และ 16: คำเตือนเลือกอันดับต่ำกว่า และผู้อนุมัติเป็นเจ้าของ/ผู้รายงาน.
     */
    @Test
    @DisplayName("ข้อ 14/16: คำเตือนการคัดเลือก")
    void rule14And16Warnings() {
        // Step 1: เลือกอันดับ 2 อย่างเดียว (k=1) → เตือน
        Car c = car(CarStatus.SUBMITTED);
        List<String> w = CarRules.selectionWarnings(c,
                selection(List.of("pc2"), SelectionStatus.PENDING, null), ANALYST.id());
        assertTrue(w.stream().anyMatch(x -> x.contains("อันดับ 2")));
        // Step 2: ผู้อนุมัติเป็นเจ้าของ CAR → เตือน
        assertTrue(w.stream().anyMatch(x -> x.contains("เจ้าของ CAR")));
        // Step 3: ผู้อนุมัติเป็นผู้รายงาน → เตือน
        assertTrue(CarRules.selectionWarnings(c, selection(List.of("pc1"), SelectionStatus.PENDING, null),
                REPORTER.id()).stream().anyMatch(x -> x.contains("ผู้รายงาน")));
        // Step 4: เลือกอันดับ 1 โดย EPG ไม่มีคำเตือน
        assertTrue(CarRules.selectionWarnings(c, selection(List.of("pc1"), SelectionStatus.PENDING, null),
                EPG.id()).isEmpty());
    }

    /**
     * กติกาข้อ 2: Cause Confirmed ต้องมีสาเหตุที่ยืนยันแล้ว.
     */
    @Test
    @DisplayName("ข้อ 2: ต้องมีสาเหตุที่ยืนยันแล้ว")
    void rule2NeedsConfirmedCause() {
        // Step 1: มีแต่สมมติฐาน
        Car c = car(CarStatus.ANALYZING);
        Cause hyp = confirmedCause();
        hyp.setStatus(CauseStatus.HYPOTHESIS);
        c.currentRound().getCauses().add(hyp);
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.CAUSE_CONFIRMED), ctx(ANALYST)),
                "ยังไม่มีสาเหตุที่ยืนยันแล้ว");
        // Step 2: ยืนยันแล้วผ่าน
        hyp.setStatus(CauseStatus.CONFIRMED);
        assertTrue(CarRules.canTransition(c, TransitionRequest.to(CarStatus.CAUSE_CONFIRMED), ctx(ANALYST)).allowed());
    }

    /**
     * ข้อ 12: วิธีระดมความคิดอย่างเดียวไม่นับเป็นหลักฐาน; ข้อ 8: ความมั่นใจต้องมีเหตุผล.
     */
    @Test
    @DisplayName("ระดมความคิดอย่างเดียวไม่นับเป็นหลักฐาน และความมั่นใจต้องมีเหตุผล")
    void brainstormingNotEvidence() {
        // Step 1: สาเหตุใช้ Fishbone อย่างเดียว
        Car c = car(CarStatus.ANALYZING);
        Cause cause = confirmedCause();
        cause.setStatus(CauseStatus.HYPOTHESIS);
        cause.setMethodIds(new java.util.ArrayList<>(List.of("m-fish")));
        cause.getEvidence().clear();
        cause.getEvidence().add(new Evidence("e", "ภาพ fishbone", "https://example.com/f", null, "m-fish",
                ANALYST.id(), NOW));
        cause.setConfidence(4);
        c.currentRound().getCauses().add(cause);
        RuleResult r = CarRules.causeEvidenceCheck(c, cause, ctx(EPG));
        // Step 2: ตรวจ
        assertBlockedWith(r, "ระดมความคิดอย่างเดียว");
        assertBlockedWith(r, "เหตุผลประกอบ");
        // Step 3: ผู้อนุมัติต้องเป็น reviewer
        assertBlockedWith(CarRules.canConfirmCause(c, cause, OWNER, ctx(OWNER)), "ผู้ทบทวน");
    }

    /**
     * ยืนยันสาเหตุโดยผู้วิเคราะห์คนเดียวกัน เป็นคำเตือนไม่ใช่ blocker.
     */
    @Test
    @DisplayName("ผู้อนุมัติคนเดียวกับผู้วิเคราะห์: เตือน")
    void sameAnalystWarning() {
        // Step 1: EPG เป็นผู้วิเคราะห์เอง
        Car c = car(CarStatus.ANALYZING);
        Cause cause = confirmedCause();
        cause.setStatus(CauseStatus.PENDING_CONFIRMATION);
        cause.setAnalystId(EPG.id());
        c.currentRound().getCauses().add(cause);
        // Step 2: ตรวจ
        RuleResult r = CarRules.canConfirmCause(c, cause, EPG, ctx(EPG));
        assertTrue(r.allowed(), () -> r.blockers().toString());
        assertTrue(r.warnings().stream().anyMatch(x -> x.contains("ผู้วิเคราะห์")));
    }

    /**
     * กติกาข้อ 3/4: มาตรการต้องผูกสาเหตุที่ยืนยันแล้ว มีผู้รับผิดชอบและกำหนดเสร็จ.
     */
    @Test
    @DisplayName("ข้อ 3/4: มาตรการต้องผูกสาเหตุยืนยัน มี owner และ due date")
    void rule3And4ActionNeedsCauseOwnerDue() {
        // Step 1: ไม่มีมาตรการ
        Car c = car(CarStatus.CAUSE_CONFIRMED);
        c.currentRound().getCauses().add(confirmedCause());
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.ACTION_PLANNED), ctx(ANALYST)),
                "อย่างน้อย 1");
        // Step 2: มาตรการไม่มี owner/due และผูกสาเหตุที่ไม่มีอยู่
        CorrectiveAction a = action(ActionStatus.PLANNED);
        a.setOwnerId(null);
        a.setDueDate(null);
        a.setCauseId("cause-x");
        c.currentRound().getActions().add(a);
        RuleResult r = CarRules.canTransition(c, TransitionRequest.to(CarStatus.ACTION_PLANNED), ctx(ANALYST));
        assertFalse(r.allowed());
        assertTrue(r.blockers().size() >= 3, r.blockers()::toString);
        // Step 3: แก้ให้ครบแล้วผ่าน
        c.currentRound().getActions().set(0, action(ActionStatus.PLANNED));
        assertTrue(CarRules.canTransition(c, TransitionRequest.to(CarStatus.ACTION_PLANNED), ctx(ANALYST)).allowed());
    }

    /**
     * อนุมัติแผนมาตรการต้องเป็นผู้ทบทวน.
     */
    @Test
    @DisplayName("อนุมัติมาตรการต้องเป็นผู้ทบทวน")
    void actionApprovalNeedsReviewer() {
        // Step 1: แผนครบ
        Car c = car(CarStatus.ACTION_PLANNED);
        c.currentRound().getCauses().add(confirmedCause());
        c.currentRound().getActions().add(action(ActionStatus.PLANNED));
        // Step 2: ผู้รับผิดชอบมาตรการอนุมัติเองไม่ได้
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.ACTION_APPROVED), ctx(OWNER)),
                "ผู้ทบทวน");
        assertTrue(CarRules.canTransition(c, TransitionRequest.to(CarStatus.ACTION_APPROVED), ctx(EPG)).allowed());
    }

    /**
     * กติกาข้อ 5: เริ่มดำเนินการต้องมีเกณฑ์ KPI ครบ.
     */
    @Test
    @DisplayName("ข้อ 5: ต้องกำหนด KPI ก่อนเริ่มดำเนินการ")
    void rule5KpiBeforeStart() {
        // Step 1: KPI ไม่ครบ
        Car c = car(CarStatus.ACTION_APPROVED);
        c.currentRound().getCauses().add(confirmedCause());
        CorrectiveAction a = action(ActionStatus.PLANNED);
        a.setKpi(null);
        c.currentRound().getActions().add(a);
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.IN_PROGRESS), ctx(OWNER)), "KPI");
    }

    /**
     * ทุกมาตรการต้องเสร็จก่อนตรวจประสิทธิผล.
     */
    @Test
    @DisplayName("มาตรการยังไม่เสร็จ ห้ามเข้าตรวจประสิทธิผล")
    void allDoneBeforeEffectiveness() {
        // Step 1: มาตรการยังดำเนินการ
        Car c = car(CarStatus.IN_PROGRESS);
        c.currentRound().getActions().add(action(ActionStatus.IN_PROGRESS));
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.EFFECTIVENESS_CHECK), ctx(OWNER)),
                "ยังดำเนินการไม่เสร็จ");
    }

    /**
     * กติกาข้อ 6: ปิดได้เมื่อทุกมาตรการผ่านการตรวจเท่านั้น; ไม่ผ่านห้ามปิด.
     */
    @Test
    @DisplayName("ข้อ 6: ตรวจไม่ผ่านห้ามปิด, เสร็จไม่เท่ากับผ่าน")
    void rule6CloseOnlyWhenPassed() {
        // Step 1: เสร็จแต่ยังไม่ตรวจ
        Car c = car(CarStatus.EFFECTIVENESS_CHECK);
        CorrectiveAction a = action(ActionStatus.DONE);
        c.currentRound().getActions().add(a);
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.CLOSED), ctx(EPG)), "ยังไม่ผ่าน");
        // Step 2: ตรวจไม่ผ่าน
        a.getChecks().add(check(Verdict.FAIL));
        assertBlockedWith(CarRules.canTransition(c, TransitionRequest.to(CarStatus.CLOSED), ctx(EPG)), "ไม่ผ่าน");
        // Step 3: ย้อนกลับไป Analyzing ทำได้เมื่อมี FAIL พร้อมเหตุผล
        TransitionRequest back = new TransitionRequest(CarStatus.ANALYZING, "วิเคราะห์ใหม่", null, List.of());
        assertTrue(CarRules.canTransition(c, back, ctx(EPG)).allowed());
        // Step 4: ผ่านแล้วปิดได้ (เตือนถ้าไม่มีบทเรียน)
        a.getChecks().add(check(Verdict.PASS));
        RuleResult ok = CarRules.canTransition(c, TransitionRequest.to(CarStatus.CLOSED), ctx(EPG));
        assertTrue(ok.allowed(), ok.blockers()::toString);
        assertTrue(ok.warnings().stream().anyMatch(x -> x.contains("บทเรียน")));
    }

    /**
     * ย้อนกลับโดยไม่มีมาตรการที่ไม่ผ่านทำไม่ได้.
     */
    @Test
    @DisplayName("ย้อนกลับต้องมีมาตรการที่ไม่ผ่าน")
    void backNeedsFail() {
        // Step 1: มาตรการ PASS
        Car c = car(CarStatus.EFFECTIVENESS_CHECK);
        CorrectiveAction a = action(ActionStatus.DONE);
        a.getChecks().add(check(Verdict.PASS));
        c.currentRound().getActions().add(a);
        // Step 2: ตรวจ
        assertBlockedWith(CarRules.canTransition(c,
                new TransitionRequest(CarStatus.ACTION_PLANNED, "x", null, List.of()), ctx(EPG)), "ไม่ผ่าน");
    }

    /**
     * Reject: ผู้ทบทวน + เหตุผล.
     */
    @Test
    @DisplayName("Reject ต้องเป็นผู้ทบทวนและมีเหตุผล")
    void rejectNeedsReviewerAndReason() {
        // Step 1: ผู้รายงาน ไม่มีเหตุผล
        RuleResult r = CarRules.canTransition(car(CarStatus.SUBMITTED), TransitionRequest.to(CarStatus.REJECTED),
                ctx(REPORTER));
        assertBlockedWith(r, "เหตุผล");
        assertBlockedWith(r, "ผู้ทบทวน");
        // Step 2: ผู้ทบทวนพร้อมเหตุผล
        assertTrue(CarRules.canTransition(car(CarStatus.SUBMITTED),
                new TransitionRequest(CarStatus.REJECTED, "ซ้ำกับ CAR อื่น", null, List.of()), ctx(EPG)).allowed());
    }

    /**
     * On Hold: ต้องมีเหตุผลและวันที่ทบทวนที่ไม่ใช่อดีต.
     */
    @Test
    @DisplayName("On Hold ต้องมีเหตุผลและวันที่ทบทวน")
    void holdNeedsReasonAndDate() {
        // Step 1: ไม่มีอะไรเลย
        Car c = car(CarStatus.ANALYZING);
        RuleResult r = CarRules.canTransition(c, TransitionRequest.to(CarStatus.ON_HOLD), ctx(ANALYST));
        assertBlockedWith(r, "เหตุผล");
        assertBlockedWith(r, "วันที่");
        // Step 2: วันที่อดีต
        assertBlockedWith(CarRules.canTransition(c, new TransitionRequest(CarStatus.ON_HOLD, "รอข้อมูล",
                LocalDate.of(2026, 1, 1), List.of()), ctx(ANALYST)), "ผ่านมาแล้ว");
        // Step 3: ถูกต้อง
        assertTrue(CarRules.canTransition(c, new TransitionRequest(CarStatus.ON_HOLD, "รอข้อมูล",
                LocalDate.of(2026, 12, 15), List.of()), ctx(ANALYST)).allowed());
        // Step 4: DRAFT พักไม่ได้
        assertFalse(CarStateMachine.allowedTargets(car(CarStatus.DRAFT)).contains(CarStatus.ON_HOLD));
    }

    /**
     * CAR ที่พัก/ปิด/ปฏิเสธ แก้ไขไม่ได้ แต่ปิดแล้วยังบันทึกการเกิดซ้ำได้.
     */
    @Test
    @DisplayName("Closed อ่านอย่างเดียว ยกเว้นบันทึกการเกิดซ้ำ")
    void closedReadOnly() {
        // Step 1: แก้ไขไม่ได้
        Car closed = car(CarStatus.CLOSED);
        closed.setClosedAt(NOW.minusDays(10));
        assertBlockedWith(CarRules.canModify(closed), "อ่านอย่างเดียว");
        Car held = car(CarStatus.ON_HOLD);
        held.setHold(new HoldInfo("รอ", LocalDate.of(2026, 12, 20), NOW, ANALYST.id()));
        assertFalse(CarRules.canModify(held).allowed());
        // Step 2: บันทึกการเกิดซ้ำได้
        assertTrue(CarRules.canRecordRecurrence(closed, ctx(EPG)).allowed());
    }

    /**
     * Reopen: ผู้ทบทวน หลักฐาน และภายในช่วงติดตาม.
     */
    @Test
    @DisplayName("Reopen ต้องอยู่ในช่วงติดตาม โดยผู้ทบทวน พร้อมหลักฐาน")
    void reopenRules() {
        // Step 1: ปิดมาแล้ว 10 วัน ระยะติดตาม 60 วัน
        Car c = car(CarStatus.CLOSED);
        c.setClosedAt(NOW.minusDays(10));
        TransitionRequest req = new TransitionRequest(CarStatus.ANALYZING, "เกิดซ้ำ", null,
                List.of(new Evidence("e-r", "หลักฐาน", "https://example.com/r", null, null, EPG.id(), NOW)));
        assertTrue(CarRules.canTransition(c, req, ctx(EPG)).allowed());
        // Step 2: ไม่ใช่ผู้ทบทวน
        assertBlockedWith(CarRules.canTransition(c, req, ctx(ANALYST)), "ผู้ทบทวน");
        // Step 3: ไม่มีหลักฐาน
        assertBlockedWith(CarRules.canTransition(c, new TransitionRequest(CarStatus.ANALYZING, "เกิดซ้ำ", null,
                List.of()), ctx(EPG)), "หลักฐาน");
        // Step 4: พ้นช่วงติดตาม
        c.setClosedAt(NOW.minusDays(61));
        assertBlockedWith(CarRules.canTransition(c, req, ctx(EPG)), "พ้นช่วงติดตาม");
    }

    /**
     * ความมั่นใจของรอบ: มาตรการที่ถูก REPLANNED ไม่นับ.
     */
    @Test
    @DisplayName("มาตรการที่ถูกวางแผนใหม่ไม่นับเป็นมาตรการที่ใช้งาน")
    void replannedExcluded() {
        // Step 1: มาตรการเดิม REPLANNED
        Car c = car(CarStatus.ACTION_PLANNED);
        AnalysisRound r = c.currentRound();
        CorrectiveAction old = action(ActionStatus.REPLANNED);
        r.getActions().add(old);
        // Step 2: ตรวจ
        assertTrue(CarRules.activeActions(c).isEmpty());
    }
}
