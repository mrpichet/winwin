package com.example.car.infrastructure.workflow;

import com.example.car.application.command.Commands;
import com.example.car.application.port.CurrentUserService;
import com.example.car.application.query.CarQueryService;
import com.example.car.application.query.ReportService;
import com.example.car.application.service.AnalysisMethodService;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.application.service.SettingsService;
import com.example.car.application.support.Csv;
import com.example.car.domain.error.BusinessRuleException;
import com.example.car.domain.error.DomainValidationException;
import com.example.car.domain.model.AnalysisKind;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Channel;
import com.example.car.domain.model.SelectionStatus;
import com.example.car.domain.model.User;
import com.example.car.domain.model.Verdict;
import com.example.car.domain.model.analysis.FiveWhysData;
import com.example.car.infrastructure.seed.SeedData;
import com.example.car.infrastructure.stats.CommonsMathStatisticsService;
import com.example.car.infrastructure.store.InMemoryCarRepository;
import com.example.car.infrastructure.store.JsonMappers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบสถานการณ์ workflow ผ่านชั้น application กับข้อมูลตัวอย่าง (seed) — ทุกการแก้ไขผ่าน CarWorkflowService.
 */
class WorkflowScenarioTest {

    private final Clock clock = Clock.system(java.time.ZoneId.of("Asia/Bangkok"));
    private InMemoryCarRepository repo;
    private CarWorkflowService workflow;
    private CarQueryService query;
    private ReportService reports;
    private final MutableActor actor = new MutableActor();

    /**
     * ผู้กระทำที่เปลี่ยนได้ระหว่างทดสอบ.
     */
    final class MutableActor implements CurrentUserService {
        private String userId;

        /**
         * เลือกผู้ใช้.
         *
         * @param id id ผู้ใช้
         */
        void as(String id) {
            // Step 1: เก็บ id
            this.userId = id;
        }

        /**
         * ผู้ใช้ปัจจุบัน.
         *
         * @return ผู้ใช้
         */
        @Override
        public Optional<User> currentUser() {
            // Step 1: ค้นจาก repository
            return userId == null ? Optional.empty()
                    : repo.load().getUsers().stream().filter(u -> u.id().equals(userId)).findFirst();
        }

        /**
         * ช่องทาง (ทดสอบเป็น API).
         *
         * @return Channel.API
         */
        @Override
        public Channel channel() {
            // Step 1: คงที่
            return Channel.API;
        }
    }

    /**
     * สร้าง service ใหม่ทุกการทดสอบ.
     */
    @BeforeEach
    void setUp() {
        // Step 1: repository ในหน่วยความจำจาก seed (ไม่เขียนไฟล์)
        repo = new InMemoryCarRepository(null, JsonMappers.snapshotMapper(), new SeedData(clock), clock);
        SettingsService settings = new SettingsService(repo, repo, actor, repo, clock);
        AnalysisMethodService analysis = new AnalysisMethodService(new CommonsMathStatisticsService(), settings);
        workflow = new CarWorkflowService(repo, repo, repo, actor, clock);
        query = new CarQueryService(repo, repo, repo, actor, analysis, clock);
        reports = new ReportService(query);
        actor.as(null);
    }

    /**
     * เวอร์ชันปัจจุบันของ CAR.
     *
     * @param id id ของ CAR
     * @return เวอร์ชัน
     */
    private long v(String id) {
        // Step 1: อ่านจาก repository
        return repo.findById(id).orElseThrow().getVersion();
    }

    /**
     * ไม่เลือกผู้กระทำ: ทุกการแก้ไขถูกปฏิเสธ.
     */
    @Test
    @DisplayName("ไม่มีผู้กระทำ: แก้ไขไม่ได้")
    void noActorBlocked() {
        // Step 1: actor = null
        BusinessRuleException ex = assertThrows(BusinessRuleException.class,
                () -> workflow.updateLessons("car-0001", v("car-0001"), "x"));
        assertTrue(ex.blockers().getFirst().contains("ทำงานในนามของ"));
    }

    /**
     * กติกาข้อ 15: แก้ candidate หลังอนุมัติ → สถานะเปลี่ยนเป็นต้องอนุมัติใหม่ และเข้า Analyzing ไม่ได้.
     */
    @Test
    @DisplayName("ข้อ 15: แก้ข้อมูลหลังอนุมัติ ต้องอนุมัติใหม่ก่อน Analyzing")
    void changeAfterApprovalRequiresReapproval() {
        // Step 1: ผู้วิเคราะห์แก้ความถี่ของ candidate
        actor.as(SeedData.ANALYST);
        workflow.saveCandidate("car-0001", v("car-0001"), "pc-0001-2",
                new Commands.CandidateInput(2, "เวลาสำหรับ review ไม่เพียงพอ", "แก้ไข", 60, 1.0, "PPB#5"));
        Car c = repo.findById("car-0001").orElseThrow();
        assertEquals(SelectionStatus.CHANGED_AFTER_APPROVAL, c.currentRound().latestSelection().orElseThrow().status());
        // Step 2: EPG พยายามเข้า Analyzing → 422
        actor.as(SeedData.EPG);
        BusinessRuleException ex = assertThrows(BusinessRuleException.class, () -> workflow.transition("car-0001",
                v("car-0001"), new Commands.Transition(CarStatus.ANALYZING, null, null, List.of())));
        assertTrue(ex.blockers().stream().anyMatch(b -> b.contains("อนุมัติ")), ex.blockers()::toString);
    }

    /**
     * On Hold: เก็บสถานะก่อนหน้า แก้ไขไม่ได้ระหว่างพัก แล้วกลับสถานะเดิม.
     */
    @Test
    @DisplayName("On Hold → Resume กลับสถานะเดิม")
    void holdAndResume() {
        // Step 1: พัก
        actor.as(SeedData.EPG);
        workflow.transition("car-0001", v("car-0001"), new Commands.Transition(CarStatus.ON_HOLD, "รอข้อมูล PPB#6",
                LocalDate.now(clock).plusDays(14), List.of()));
        Car held = repo.findById("car-0001").orElseThrow();
        assertEquals(CarStatus.ON_HOLD, held.getStatus());
        assertEquals(CarStatus.TRIAGED, held.getPreviousStatus());
        // Step 2: ระหว่างพักแก้ไขไม่ได้
        assertThrows(BusinessRuleException.class, () -> workflow.updateLessons("car-0001", v("car-0001"), "x"));
        // Step 3: กลับมาทำต่อ
        workflow.transition("car-0001", v("car-0001"),
                new Commands.Transition(CarStatus.TRIAGED, "ได้ข้อมูลแล้ว", null, List.of()));
        assertEquals(CarStatus.TRIAGED, repo.findById("car-0001").orElseThrow().getStatus());
    }

    /**
     * ตรวจประสิทธิผลไม่ผ่าน → ห้ามปิด → ย้อนไป Analyzing เปิดรอบใหม่.
     */
    @Test
    @DisplayName("ตรวจไม่ผ่าน: ห้ามปิด ย้อนไปวิเคราะห์เปิดรอบใหม่")
    void failOpensNewRound() {
        // Step 1: EPG ทบทวนผลเป็น FAIL
        actor.as(SeedData.EPG);
        workflow.reviewEffectiveness("car-0010", v("car-0010"), "chk-0010-1", Verdict.FAIL, "ยังไม่ถึงเป้า");
        // Step 2: ปิดไม่ได้
        assertThrows(BusinessRuleException.class, () -> workflow.transition("car-0010", v("car-0010"),
                new Commands.Transition(CarStatus.CLOSED, null, null, List.of())));
        // Step 3: ย้อนกลับ Analyzing → รอบใหม่
        int roundsBefore = repo.findById("car-0010").orElseThrow().getRounds().size();
        workflow.transition("car-0010", v("car-0010"),
                new Commands.Transition(CarStatus.ANALYZING, "สาเหตุยังไม่ครบ", null, List.of()));
        Car c = repo.findById("car-0010").orElseThrow();
        assertEquals(CarStatus.ANALYZING, c.getStatus());
        assertEquals(roundsBefore + 1, c.getRounds().size());
        assertTrue(c.getRounds().get(roundsBefore - 1).isClosed());
    }

    /**
     * Reopen ภายในช่วงติดตามเปิดรอบใหม่และทำเครื่องหมายปัญหาซ้ำ; พ้นช่วงแล้วทำไม่ได้.
     */
    @Test
    @DisplayName("Reopen ภายในช่วงติดตาม / พ้นช่วงแล้วไม่ได้")
    void reopen() {
        // Step 1: car-0003 ปิดมา 20 วัน
        actor.as(SeedData.EPG);
        List<Commands.EvidenceInput> ev = List.of(new Commands.EvidenceInput("พบซ้ำ", "https://example.com/x", null, null));
        workflow.transition("car-0003", v("car-0003"),
                new Commands.Transition(CarStatus.ANALYZING, "ปัญหาเกิดซ้ำ", null, ev));
        Car c = repo.findById("car-0003").orElseThrow();
        assertEquals(CarStatus.ANALYZING, c.getStatus());
        assertTrue(c.isRecurring());
        assertEquals(1, c.getReopenHistory().size());
        // Step 2: car-0011 ปิดมา 120 วัน
        BusinessRuleException ex = assertThrows(BusinessRuleException.class, () -> workflow.transition("car-0011",
                v("car-0011"), new Commands.Transition(CarStatus.ANALYZING, "ซ้ำ", null, ev)));
        assertTrue(ex.blockers().stream().anyMatch(b -> b.contains("พ้นช่วงติดตาม")));
    }

    /**
     * ชนิดข้อมูลการวิเคราะห์ต้องตรงกับ kind (400).
     */
    @Test
    @DisplayName("ข้อมูลวิเคราะห์ไม่ตรงชนิด: 400")
    void analysisKindMismatch() {
        // Step 1: ส่ง FIVE_WHYS data แต่ระบุ PARETO
        actor.as(SeedData.ANALYST);
        assertThrows(DomainValidationException.class, () -> workflow.saveAnalysis("car-0004", v("car-0004"), null,
                new Commands.AnalysisInput(AnalysisKind.PARETO, "m-pareto", "x", List.of(),
                        new FiveWhysData("p", List.of("a"), "r"))));
    }

    /**
     * Audit log บันทึกผู้กระทำและช่องทาง.
     */
    @Test
    @DisplayName("Audit log บันทึกผู้กระทำและช่องทาง")
    void auditRecordsChannel() {
        // Step 1: แก้บทเรียน
        actor.as(SeedData.ANALYST);
        workflow.updateLessons("car-0001", v("car-0001"), "บทเรียนทดสอบ");
        // Step 2: ตรวจ entry ล่าสุด
        List<AuditEntry> log = query.audit("car-0001");
        AuditEntry last = log.stream().max(java.util.Comparator.comparing(AuditEntry::at)).orElseThrow();
        assertEquals(SeedData.ANALYST, last.actorId());
        assertEquals(Channel.API, last.channel());
    }

    /**
     * CSV: นำเข้า candidate และป้องกัน CSV injection ตอนส่งออก.
     */
    @Test
    @DisplayName("CSV import และ escape สูตรตอน export")
    void csvImportAndInjection() {
        // Step 1: นำเข้า (มีหัวตาราง, ค่าที่ขึ้นต้นด้วย =)
        actor.as(SeedData.ANALYST);
        String csv = "category,frequency,weight,description,source\n=HYPERLINK(\"x\"),5,1,\"มี,จุลภาค\",log\nปกติ,3,,,\n";
        workflow.importCandidates("car-0008", v("car-0008"), csv, true);
        var cands = repo.findById("car-0008").orElseThrow().currentRound().getProblemCandidates();
        assertEquals(2, cands.size());
        assertEquals("มี,จุลภาค", cands.getFirst().description());
        assertEquals(1.0, cands.get(1).weight());
        // Step 2: cell() ใส่ ' นำหน้าค่าที่ขึ้นต้นด้วยสูตร
        assertEquals("\"'=HYPERLINK(\"\"x\"\")\"", Csv.cell("=HYPERLINK(\"x\")"));
        assertEquals("\"'-1+2\"", Csv.cell("-1+2"));
        // Step 3: รายงานส่งออกขึ้นต้นด้วย BOM
        assertTrue(reports.export("cars").startsWith("﻿"));
        // Step 4: ความถี่ติดลบถูกปฏิเสธ
        assertThrows(DomainValidationException.class,
                () -> workflow.importCandidates("car-0008", v("car-0008"), "a,-1,1,,\n", true));
    }

    /**
     * ตัวเลือก transition ส่ง blockers ภาษาไทยให้ UI แสดงเหตุผลปุ่มที่กดไม่ได้.
     */
    @Test
    @DisplayName("Transition options มี blockers ภาษาไทย")
    void transitionOptionsExplainBlockers() {
        // Step 1: ผู้รายงานดูตัวเลือกของ car-0001 (TRIAGED)
        actor.as(SeedData.REPORTER);
        var opts = query.transitions("car-0001");
        var reject = opts.stream().filter(o -> o.target() == CarStatus.REJECTED).findFirst().orElseThrow();
        // Step 2: Reject ต้องเป็นผู้ทบทวน
        assertFalse(reject.allowed());
        assertTrue(reject.blockers().stream().anyMatch(b -> b.contains("ผู้ทบทวน")), reject.blockers()::toString);
    }
}
