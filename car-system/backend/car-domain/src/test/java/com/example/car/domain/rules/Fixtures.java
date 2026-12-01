package com.example.car.domain.rules;

import com.example.car.domain.model.ActionStatus;
import com.example.car.domain.model.AnalysisKind;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CauseStatus;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.EffectivenessCheck;
import com.example.car.domain.model.Evidence;
import com.example.car.domain.model.KpiComparator;
import com.example.car.domain.model.KpiCriteria;
import com.example.car.domain.model.ProblemCandidate;
import com.example.car.domain.model.ProblemCollection;
import com.example.car.domain.model.ProblemSelection;
import com.example.car.domain.model.Role;
import com.example.car.domain.model.SelectionStatus;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.ToolLevel;
import com.example.car.domain.model.User;
import com.example.car.domain.model.Verdict;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

/**
 * ข้อมูลทดสอบสำหรับ Rules Engine (pure Java ไม่พึ่ง infrastructure).
 */
final class Fixtures {

    static final OffsetDateTime NOW = OffsetDateTime.of(2026, 12, 1, 10, 0, 0, 0, ZoneOffset.ofHours(7));
    static final User REPORTER = new User("u-rep", "ผู้รายงาน", "rep@example.com", Set.of(Role.REPORTER), "QA", true);
    static final User ANALYST = new User("u-ana", "ผู้วิเคราะห์", "ana@example.com", Set.of(Role.ANALYST), "Dev", true);
    static final User EPG = new User("u-epg", "อีพีจี", "epg@example.com", Set.of(Role.REVIEWER, Role.EPG), "SEPG", true);
    static final User PM = new User("u-pm", "พีเอ็ม", "pm@example.com", Set.of(Role.PM, Role.REVIEWER), "PMO", true);
    static final User OWNER = new User("u-own", "เจ้าของมาตรการ", "own@example.com", Set.of(Role.ACTION_OWNER), "Dev", true);

    /**
     * ป้องกันการสร้างอินสแตนซ์.
     */
    private Fixtures() {
    }

    /**
     * การตั้งค่าทดสอบ: ผู้ใช้ 5 คน และวิธีวิเคราะห์ 2 วิธี (ข้อมูล และระดมความคิด).
     *
     * @return Settings
     */
    static Settings settings() {
        // Step 1: ผู้ใช้และแคตตาล็อกวิธี
        Settings s = new Settings();
        s.getUsers().addAll(List.of(REPORTER, ANALYST, EPG, PM, OWNER));
        s.getAnalysisMethods().add(new AnalysisMethod("m-pareto", "Pareto", Set.of(), "", "", "", false,
                ToolLevel.BUILT_IN_TOOL, AnalysisKind.PARETO, true));
        s.getAnalysisMethods().add(new AnalysisMethod("m-fish", "Fishbone", Set.of(), "", "", "", true,
                ToolLevel.BUILT_IN_TOOL, AnalysisKind.FISHBONE, true));
        return s;
    }

    /**
     * บริบทของกฎ.
     *
     * @param actor ผู้กระทำ
     * @return RuleContext
     */
    static RuleContext ctx(User actor) {
        // Step 1: ใช้เวลาคงที่
        return new RuleContext(settings(), NOW, actor);
    }

    /**
     * CAR ระดับองค์กรที่ข้อมูลครบสำหรับการส่ง.
     *
     * @param status สถานะ
     * @return Car
     */
    static Car car(CarStatus status) {
        // Step 1: ข้อมูลทั่วไป
        Car c = new Car();
        c.setId("car-t");
        c.setCarCode("CAR-T-1");
        c.setCarName("ทดสอบ");
        c.setCarLevel(CarLevel.ORGANIZATION);
        c.setCarOwnerId(ANALYST.id());
        c.setReporterId(REPORTER.id());
        c.setStatus(status);
        c.setCreatedAt(NOW.minusDays(30));
        c.setProblemCollection(new ProblemCollection("Q3", null, null, "Defect", null, null, "ปัญหา", null));
        c.getEvidence().add(new Evidence("ev-1", "หลักฐาน", "https://example.com", null, null, REPORTER.id(), NOW));
        // Step 2: รอบที่ 1 พร้อม candidate 3 รายการ (54/3/1)
        AnalysisRound r = new AnalysisRound();
        r.setNumber(1);
        r.setOpenedAt(NOW.minusDays(30));
        r.getProblemCandidates().addAll(List.of(
                new ProblemCandidate("pc1", 1, "A", "a", 54, 1, null),
                new ProblemCandidate("pc2", 2, "B", "b", 3, 1, null),
                new ProblemCandidate("pc3", 3, "C", "c", 1, 1, null)));
        c.getRounds().add(r);
        return c;
    }

    /**
     * การคัดเลือกปัญหา.
     *
     * @param ids        ปัญหาที่เลือก
     * @param status     สถานะ
     * @param approverId ผู้อนุมัติ
     * @return ProblemSelection
     */
    static ProblemSelection selection(List<String> ids, SelectionStatus status, String approverId) {
        // Step 1: สร้าง revision 1
        boolean approved = status == SelectionStatus.APPROVED;
        return new ProblemSelection("sel-1", 1, ids, Role.EPG, approverId, approved ? NOW.toLocalDate() : null,
                "สรุปการตัดสินใจ", "เหตุผล", status, NOW, ANALYST.id(), approved ? NOW : null, List.of(), null);
    }

    /**
     * สาเหตุที่ยืนยันแล้ว.
     *
     * @return Cause
     */
    static Cause confirmedCause() {
        // Step 1: สาเหตุพร้อมหลักฐาน
        Cause c = new Cause();
        c.setId("cause-1");
        c.setDescription("สาเหตุ");
        c.setAnalystId(ANALYST.id());
        c.setMethodIds(new java.util.ArrayList<>(List.of("m-pareto")));
        c.getEvidence().add(new Evidence("ev-c", "ข้อมูล", "https://example.com/d", null, "m-pareto",
                ANALYST.id(), NOW));
        c.setStatus(CauseStatus.CONFIRMED);
        return c;
    }

    /**
     * มาตรการที่ข้อมูลครบ.
     *
     * @param status สถานะ
     * @return CorrectiveAction
     */
    static CorrectiveAction action(ActionStatus status) {
        // Step 1: ผูกสาเหตุ cause-1 พร้อม KPI ครบ
        CorrectiveAction a = new CorrectiveAction();
        a.setId("act-1");
        a.setCauseId("cause-1");
        a.setTitle("มาตรการ");
        a.setOwnerId(OWNER.id());
        a.setDueDate(LocalDate.of(2026, 12, 31));
        a.setStatus(status);
        a.setKpi(new KpiCriteria("defect", "นิยาม", "Jira", 10.0, 3.0, KpiComparator.LTE, 30));
        return a;
    }

    /**
     * ผลวัดประสิทธิผล.
     *
     * @param verdict ผลการทบทวน
     * @return EffectivenessCheck
     */
    static EffectivenessCheck check(Verdict verdict) {
        // Step 1: ผลวัดที่ผ่านเกณฑ์ตัวเลข
        return new EffectivenessCheck("chk-1", 2, 40, "Jira", true, null, List.of(), OWNER.id(), NOW, true,
                verdict, verdict == Verdict.PENDING ? null : EPG.id(), verdict == Verdict.PENDING ? null : NOW,
                null, List.of());
    }
}
