package car.infrastructure.seed;

import car.domain.flow.CarFlow;
import car.domain.flow.ProblemRecord;
import car.domain.model.*;
import car.domain.model.analysis.*;
import car.infrastructure.store.Snapshot;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import static car.domain.model.CarStatus.*;

/**
 * Seed data ตัวอย่าง (ชื่อบุคคล อีเมล และรหัสโครงการเป็นข้อมูลสมมติทั้งหมด).
 * <p>วันที่ทั้งหมดคำนวณสัมพันธ์กับ "วันนี้" เพื่อให้มีเคสเกินกำหนด/ใกล้ครบกำหนด/On Hold ค้างนานเสมอ</p>
 * <ul>
 *   <li>CAR-2026-0001 เลียนแบบแบบฟอร์ม: Organization, "CAR of Review Effectiveness PPB#5", Pareto 54/3/1, EPG อนุมัติ</li>
 *   <li>CAR-2026-0002 กำลังดำเนินการ มี action เกินกำหนด + FMEA + สถิติก่อน–หลัง</li>
 *   <li>CAR-2026-0003 ปิดแล้ว ตรวจประสิทธิผลผ่าน + Bottleneck + ต้นทุน + บทเรียน</li>
 *   <li>CAR-2026-0004 ตรวจไม่ผ่าน → รอบวิเคราะห์ที่ 2 (เก็บรอบเดิม)</li>
 *   <li>CAR-2026-0005 On Hold ค้างนาน</li>
 *   <li>CAR-2026-0006 Rejected</li>
 *   <li>CAR-2026-0007 Reopen (เกิดซ้ำ) + ODC</li>
 *   <li>CAR-2026-0008 ร่าง, CAR-2026-0009 ส่งแล้ว รออนุมัติคัดเลือกปัญหา</li>
 *   <li>CAR-2026-0010 ตรวจประสิทธิผล รอผู้ทบทวนตัดสิน, CAR-2026-0011 ปิดแล้วพ้นช่วงติดตาม</li>
 * </ul>
 */
public final class SeedData implements Supplier<Snapshot> {

    /** ผู้รายงาน */
    public static final String REPORTER = "u-somchai";
    /** ผู้วิเคราะห์ */
    public static final String ANALYST = "u-wipa";
    /** ผู้ทบทวน + EPG */
    public static final String EPG = "u-prasert";
    /** ผู้รับผิดชอบมาตรการ */
    public static final String OWNER = "u-kamol";
    /** ผู้ดูแลระบบ + ผู้ทบทวน */
    public static final String ADMIN = "u-arun";
    /** PM + ผู้ทบทวน */
    public static final String PM = "u-napa";

    private final Clock clock;
    private OffsetDateTime now;
    private int seq;

    /**
     * สร้างตัวสร้าง seed.
     *
     * @param clock นาฬิกา (กำหนด "วันนี้")
     */
    public SeedData(Clock clock) {
        this.clock = clock;
    }

    /**
     * สร้าง snapshot ของข้อมูลตัวอย่างชุดใหม่.
     *
     * @return snapshot
     */
    @Override
    public Snapshot get() {
        // Step 1: กำหนดเวลาอ้างอิงและรีเซ็ตตัวนับรหัส
        now = OffsetDateTime.now(clock).withNano(0);
        seq = 0;
        // Step 2: การตั้งค่าและ CAR ตัวอย่าง
        Settings s = settings();
        List<Car> cars = List.of(car1(), car2(), car3(), car4(), car5(), car6(), car7(), car8(), car9(), car10(), car11());
        // Step 3: AuditLog เริ่มต้น
        List<AuditEntry> audit = new ArrayList<>();
        for (Car c : cars) {
            audit.add(new AuditEntry(id("aud"), c.getCreatedAt(), "system", "ระบบ", Channel.SYSTEM, null, c.getId(),
                    c.getCarCode(), "SEED", "สร้างจากข้อมูลตัวอย่าง (seed data)"));
        }
        // Step 4: ทะเบียนปัญหาและ CAR Flow ตัวอย่างที่ปิดแล้ว (ให้ระบบกฎนำสาเหตุมาใช้ซ้ำได้)
        List<ProblemRecord> records = FlowSeed.problemRecords(now.toLocalDate());
        List<CarFlow> flows = List.of(FlowSeed.completedFlow(records, now));
        return new Snapshot(Snapshot.CURRENT_SCHEMA_VERSION, now, s, cars, audit, flows, records);
    }

    // ------------------------------------------------------------------------------------------------
    // การตั้งค่า
    // ------------------------------------------------------------------------------------------------

    /**
     * รายชื่อผู้ใช้เริ่มต้นในหน่วยความจำ (ใช้สำหรับ session actor / API tests โดยไม่ต้องมีตาราง car_user).
     *
     * @return รายชื่อผู้ใช้
     */
    public static List<User> defaultUsers() {
        return List.of(
                new User(REPORTER, "สมชาย ใจดี", "somchai@example.com", Set.of(Role.REPORTER), "QA", true,
                        Set.of("PRJ-ALPHA")),
                new User(ANALYST, "วิภา รักงาน", "wipa@example.com", Set.of(Role.ANALYST, Role.REPORTER), "Dev", true,
                        Set.of("PRJ-ALPHA", "PRJ-BETA")),
                new User(EPG, "ประเสริฐ ทบทวน", "prasert@example.com", Set.of(Role.REVIEWER, Role.EPG), "SEPG", true),
                new User(OWNER, "กมล ทำจริง", "kamol@example.com", Set.of(Role.ACTION_OWNER), "Dev", true,
                        Set.of("PRJ-ALPHA")),
                new User(ADMIN, "อรุณ ผู้ดูแล", "arun@example.com", Set.of(Role.ADMIN, Role.REVIEWER), "Infra", true),
                new User(PM, "นภา โครงการ", "napa@example.com", Set.of(Role.PM, Role.REVIEWER), "PMO", true,
                        Set.of("PRJ-BETA", "PRJ-GAMMA")));
    }

    /**
     * การตั้งค่าเริ่มต้น.
     *
     * @return การตั้งค่า
     */
    Settings settings() {
        Settings s = new Settings();
        s.setVersion(1);
        // Step 1: ผู้ใช้ 6 คนคนละบทบาท (สมมติ)
        s.setUsers(defaultUsers());
        s.setTeams(List.of("Dev", "QA", "SEPG", "PMO", "Infra"));
        s.setProcesses(List.of("Peer Review", "Testing", "Requirement", "Build & Deployment", "Project Planning", "Customer Support"));
        s.setScoreLevels(List.of(
                new ScoreLevel(1, "ต่ำมาก", "ผลกระทบ/โอกาสน้อยมาก แทบไม่มีผลต่องาน"),
                new ScoreLevel(2, "ต่ำ", "มีผลเล็กน้อย แก้ไขได้ภายในทีม"),
                new ScoreLevel(3, "ปานกลาง", "มีผลต่อกำหนดการหรือคุณภาพบางส่วน"),
                new ScoreLevel(4, "สูง", "มีผลต่อลูกค้าหรือหลายโครงการ"),
                new ScoreLevel(5, "สูงมาก", "มีผลรุนแรงต่อลูกค้า/องค์กร ต้องแก้ไขเร่งด่วน")));
        s.setMetricTemplates(List.of(
                new MetricTemplate("mt-review-eff", "Review Effectiveness (%)", "จำนวน defect ที่พบจาก review ÷ defect ทั้งหมด × 100", "%", KpiComparator.GTE),
                new MetricTemplate("mt-defect-density", "Defect Density", "จำนวน defect ÷ KLOC", "defect/KLOC", KpiComparator.LTE),
                new MetricTemplate("mt-escaped", "Escaped Defects", "จำนวน defect ที่หลุดไปถึง UAT/Production ต่อ release", "ครั้ง", KpiComparator.LTE),
                new MetricTemplate("mt-lead-time", "Lead Time (ชั่วโมง)", "เวลาตั้งแต่รับงานจนเสร็จ", "ชั่วโมง", KpiComparator.LTE)));
        s.setAnalysisMethods(methods());
        s.setOdcOptions(new OdcOptions(
                List.of("Function", "Interface", "Checking", "Assignment", "Timing/Serialization", "Build/Package/Merge", "Documentation", "Algorithm"),
                List.of("Design Conformance", "Logic/Flow", "Backward Compatibility", "Lateral Compatibility", "Concurrency", "Internal Document",
                        "Rare Situation", "Coverage", "Variation", "Sequencing", "Interaction", "Workload/Stress", "Recovery", "Startup/Restart",
                        "Software Configuration"),
                List.of("Design Review", "Code Inspection", "Unit Test", "Function Test", "System Test", "UAT"),
                List.of("Capability", "Usability", "Performance", "Reliability", "Installability", "Maintainability", "Documentation", "Security", "Integrity")));
        s.setProjects(List.of(new Project("PRJ-ALPHA", "ระบบบริหารคลังสินค้า (สมมติ)", true),
                new Project("PRJ-BETA", "แอปบริการลูกค้า (สมมติ)", true),
                new Project("PRJ-GAMMA", "ระบบออกใบเสร็จ (สมมติ)", true)));
        s.setOrganizationalFocus(List.of(
                new OrganizationalFocus("of-review", "Review Effectiveness", "ประสิทธิผลของการ review งาน", true),
                new OrganizationalFocus("of-defect", "Defect Density", "ความหนาแน่นของข้อบกพร่อง", true),
                new OrganizationalFocus("of-schedule", "Schedule Variance", "ความคลาดเคลื่อนของกำหนดการ", true)));
        s.setDataTypes(List.of("Problem", "Defect"));
        // Step 2: จำนวนวันแจ้งเตือนแยกตาม priority (ค่าเริ่มต้น 7 วัน)
        Map<Priority, Integer> alert = new EnumMap<>(Priority.class);
        alert.put(Priority.CRITICAL, 14);
        alert.put(Priority.HIGH, 10);
        alert.put(Priority.MEDIUM, 7);
        alert.put(Priority.LOW, 3);
        s.setAlertDaysByPriority(alert);
        return s;
    }

    /**
     * รายการวิธีวิเคราะห์เริ่มต้น.
     *
     * @return รายการวิธี
     */
    static List<AnalysisMethod> methods() {
        return List.of(
                new AnalysisMethod("m-pareto", "Pareto", Set.of(AnalysisStage.PROBLEM_SELECTION, AnalysisStage.DEFECT_GROUPING),
                        "จัดลำดับปัญหา/defect ตามความถี่หรือผลกระทบ เพื่อเลือกกลุ่มสำคัญ (80/20)",
                        "บอกความถี่ ไม่บอกสาเหตุ ข้อมูลต้องจัดหมวดอย่างสม่ำเสมอ", "กราฟแท่ง + Cum. %", false, ToolLevel.BUILT_IN_TOOL, AnalysisKind.PARETO, true),
                new AnalysisMethod("m-fmea", "FMEA", Set.of(AnalysisStage.ROOT_CAUSE, AnalysisStage.CAUSE_CONFIRMATION),
                        "ประเมินความเสี่ยงของ failure mode ด้วย Severity × Occurrence × Detection",
                        "คะแนนเป็นการประเมินของทีม ต้องมีเหตุผลต่อคะแนน และไม่ใช้ RPN ตัดสินอัตโนมัติ", "ตาราง RPN", false, ToolLevel.BUILT_IN_TOOL, AnalysisKind.FMEA, true),
                new AnalysisMethod("m-fishbone", "Fishbone", Set.of(AnalysisStage.ROOT_CAUSE),
                        "ระดมความคิดหาสาเหตุที่เป็นไปได้ตามหมวด (6M)", "เป็นสมมติฐาน ไม่ใช่หลักฐานยืนยันสาเหตุ", "แผนภาพก้างปลา", true, ToolLevel.TEMPLATE, AnalysisKind.FISHBONE, true),
                new AnalysisMethod("m-5whys", "5 Whys", Set.of(AnalysisStage.ROOT_CAUSE),
                        "ถามทำไมซ้ำเพื่อไล่หาสาเหตุราก", "ขึ้นกับประสบการณ์ผู้ถาม อาจได้สาเหตุเดียว", "ลำดับเหตุผล", true, ToolLevel.TEMPLATE, AnalysisKind.FIVE_WHYS, true),
                new AnalysisMethod("m-processmap", "Process Map", Set.of(AnalysisStage.ROOT_CAUSE),
                        "ทำแผนผังกระบวนการเพื่อหาจุดที่ปัญหาเกิด", "เป็นการระดมความคิด ไม่ใช่หลักฐาน", "แผนผังกระบวนการ (แนบไฟล์)", true, ToolLevel.TEMPLATE, null, true),
                new AnalysisMethod("m-bottleneck", "Bottleneck Analysis", Set.of(AnalysisStage.ROOT_CAUSE, AnalysisStage.CAUSE_CONFIRMATION),
                        "หาขั้นตอนที่ช้าที่สุด/คิวยาวที่สุดจากเวลาที่วัดได้", "ไม่จำลองกระบวนการ ใช้ค่าเฉลี่ยที่กรอก", "ตารางขั้นตอน + สรุป", false,
                        ToolLevel.CLASSIFICATION_FORM, AnalysisKind.BOTTLENECK, true),
                new AnalysisMethod("m-odc", "ODC (Orthogonal Defect Classification)", Set.of(AnalysisStage.DEFECT_GROUPING, AnalysisStage.ROOT_CAUSE),
                        "จัดประเภท defect (type, trigger, activity, impact) เพื่อดูรูปแบบเชิงกระบวนการ", "ต้องจัดประเภทอย่างสม่ำเสมอ ชุดค่าตั้งค่าได้",
                        "ตารางจัดประเภท + สรุปจำนวน", false, ToolLevel.CLASSIFICATION_FORM, AnalysisKind.ODC, true),
                new AnalysisMethod("m-stat-compare", "สถิติ: เปรียบเทียบก่อน–หลัง (t-test)", Set.of(AnalysisStage.CAUSE_CONFIRMATION, AnalysisStage.EFFECTIVENESS),
                        "ทดสอบว่าค่าเฉลี่ยก่อน–หลังต่างกันจริงหรือไม่ พร้อมช่วงความเชื่อมั่น", "ต้องใช้นิยามตัวชี้วัดเดียวกัน ตัวอย่างน้อยผลไม่น่าเชื่อถือ",
                        "ค่า t, p-value, ช่วงความเชื่อมั่น", false, ToolLevel.BUILT_IN_TOOL, AnalysisKind.STATISTICS, true),
                new AnalysisMethod("m-stat-corr", "สถิติ: correlation/regression", Set.of(AnalysisStage.CAUSE_CONFIRMATION),
                        "ดูความสัมพันธ์ระหว่างตัวแปร", "correlation ไม่ยืนยันเหตุและผล", "r, R², สมการถดถอย", false, ToolLevel.BUILT_IN_TOOL, AnalysisKind.STATISTICS, true),
                new AnalysisMethod("m-stat-external", "สถิติขั้นสูง (ANOVA, control chart, regression ซับซ้อน)", Set.of(AnalysisStage.CAUSE_CONFIRMATION, AnalysisStage.EFFECTIVENESS),
                        "บันทึกผลที่วิเคราะห์จาก Excel/Minitab/Python", "ระบบไม่คำนวณซ้ำ ต้องแนบไฟล์ผลเป็นหลักฐาน", "สรุปผล + ไฟล์แนบ", false,
                        ToolLevel.EXTERNAL_RESULT, AnalysisKind.EXTERNAL, true));
    }

    // ------------------------------------------------------------------------------------------------
    // CAR ตัวอย่าง
    // ------------------------------------------------------------------------------------------------

    /**
     * CAR ที่เลียนแบบแบบฟอร์ม: Organization, Review Effectiveness PPB#5, Pareto 54/3/1, EPG อนุมัติ.
     *
     * @return CAR
     */
    Car car1() {
        Car c = base("car-0001", "CAR-2026-0001", "CAR of Review Effectiveness PPB#5", CarLevel.ORGANIZATION, null,
                ANALYST, REPORTER, "SEPG", "Peer Review", Priority.HIGH, 30);
        c.setProblemCollection(new ProblemCollection("PPB#5 or Jan 11 - May 11", null, null, "Problem", "of-review",
                "ข้อมูลจากรายงาน PPB#5 (สมมติ)",
                "Review Effectiveness ของ PPB#5 ต่ำกว่าเป้าหมายขององค์กร (62% เทียบเป้า 80%)\nข้อบกพร่องจำนวนมากหลุดไปพบในขั้นทดสอบแทนที่จะพบจาก review",
                "PPB#5"));
        c.setPriorityScore(new PriorityScore(4, 4, 3, "กระทบคุณภาพทุกโครงการที่ใช้กระบวนการ review เดียวกัน (สมมติ)"));
        c.setMetrics(List.of(new Metric("met-0001", "Review Effectiveness (%)", "defect จาก review ÷ defect ทั้งหมด × 100", "%",
                62.0, 80.0, 100.0, 70.0, "PPB#5", "ปรับ USL/LSL ของ PPB#4 และ PPB#5", "รายงาน PPB (สมมติ)")));
        c.setEvidence(List.of(ev("รายงาน PPB#5 (สมมติ)", "https://example.com/ppb5-report", null, REPORTER, 29)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(
                new ProblemCandidate("pc-0001-1", 1, "Review ไม่ครอบคลุม checklist", "ผู้ review ข้ามหัวข้อใน checklist", 54, 1, "บันทึก review PPB#5"),
                new ProblemCandidate("pc-0001-2", 2, "เวลาสำหรับ review ไม่เพียงพอ", "ได้รับเอกสารใกล้วันส่งงาน", 3, 1, "แบบสอบถามทีม"),
                new ProblemCandidate("pc-0001-3", 3, "ผู้ review ขาดความรู้ในโดเมน", "ผู้ review ใหม่ยังไม่ผ่านการอบรม", 1, 1, "บันทึก review PPB#5")));
        r.setSelectionHistory(List.of(new ProblemSelection("sel-0001", 1, List.of("pc-0001-1"), Role.EPG, EPG, now.minusDays(25).toLocalDate(),
                "เลือกปัญหาเพื่อดำเนินการวิเคราะห์: Review ไม่ครอบคลุม checklist (อันดับ 1, Freq. × Wt. = 54, Cum. % = 93.10)",
                "ปัญหาอันดับ 1 คิดเป็น 93.10% ของทั้งหมด แก้ไขแล้วจะเห็นผลชัดที่สุด", SelectionStatus.APPROVED, now.minusDays(25), ANALYST,
                now.minusDays(25), List.of(), null)));
        r.setAnalyses(List.of(new AnalysisArtifact("ana-0001-pareto", AnalysisKind.PARETO, "m-pareto", "Pareto ของ defect จาก review PPB#5",
                List.of(), ANALYST, now.minusDays(26), new ParetoData(List.of(
                new ParetoInput("d1", 1, "Logic", 21, 1), new ParetoInput("d2", 2, "Interface", 12, 1),
                new ParetoInput("d3", 3, "Documentation", 6, 1), new ParetoInput("d4", 4, "Standard", 4, 1))))));
        history(c, 30, DRAFT, SUBMITTED, REPORTER, null);
        history(c, 25, SUBMITTED, TRIAGED, EPG, null);
        return c;
    }

    /**
     * CAR กำลังดำเนินการ มี action เกินกำหนด + FMEA + สถิติก่อน–หลัง.
     *
     * @return CAR
     */
    Car car2() {
        Car c = base("car-0002", "CAR-2026-0002", "Defect หลุดไปถึง UAT สูงกว่าเป้า", CarLevel.PROJECT, "PRJ-ALPHA",
                ANALYST, REPORTER, "Dev", "Testing", Priority.HIGH, 60);
        c.setProblemCollection(new ProblemCollection("Release 3.1 – 3.3", now.minusDays(120).toLocalDate(), now.minusDays(60).toLocalDate(),
                "Defect", "of-defect", null, "จำนวน defect ที่หลุดไปพบใน UAT เฉลี่ย 9 รายการต่อ release (เป้าหมาย ≤ 4)", "Baseline R3.0"));
        c.setPriorityScore(new PriorityScore(4, 5, 4, "ลูกค้าพบ defect ซ้ำทุก release กระทบความเชื่อมั่น"));
        c.setEvidence(List.of(ev("สรุป defect UAT R3.1–3.3", "https://example.com/uat-defects", null, REPORTER, 59)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(
                new ProblemCandidate("pc-0002-1", 1, "ไม่มี regression test อัตโนมัติ", null, 14, 1, "test report"),
                new ProblemCandidate("pc-0002-2", 2, "test case ไม่ครอบคลุม requirement ใหม่", null, 9, 1.5, "RTM"),
                new ProblemCandidate("pc-0002-3", 3, "สภาพแวดล้อมทดสอบไม่ตรง production", null, 4, 1, "incident log")));
        r.setSelectionHistory(List.of(approvedSel("sel-0002", List.of("pc-0002-1", "pc-0002-2"), Role.PM, PM, 55,
                "สองอันดับแรกรวมกัน 84% ของคะแนน และแก้ได้ภายในทีม")));
        Cause cause = cause("cause-0002-1", "ไม่มี regression test อัตโนมัติสำหรับโมดูลหลัก", "Method", ANALYST,
                List.of("m-stat-compare", "m-fmea"), CauseStatus.CONFIRMED, EPG, 45);
        cause.setAnalysisIds(List.of("ana-0002-stat", "ana-0002-fmea"));
        cause.setEvidence(List.of(ev("ผล t-test release ที่มี/ไม่มี regression", "https://example.com/stat-r3", "m-stat-compare", ANALYST, 47),
                ev("ตาราง FMEA ของกระบวนการทดสอบ", "https://example.com/fmea-test", "m-fmea", ANALYST, 47)));
        cause.setConfidence(4);
        cause.setConfidenceRationale("ข้อมูล 2 ช่วงเวลาแสดงความต่างชัดเจน และสอดคล้องกับ FMEA");
        r.setCauses(new ArrayList<>(List.of(cause)));
        r.setAnalyses(List.of(
                new AnalysisArtifact("ana-0002-stat", AnalysisKind.STATISTICS, "m-stat-compare", "Escaped defects: โมดูลที่มี vs ไม่มี regression",
                        List.of("cause-0002-1"), ANALYST, now.minusDays(48), new StatisticsData(StatTestKind.TWO_SAMPLE_T,
                        "จำนวน defect ที่หลุดถึง UAT ต่อ sprint", "Jira (สมมติ)", "ไม่มี regression", "มี regression",
                        List.of(9.0, 11.0, 8.0, 10.0, 12.0, 9.0, 10.0, 11.0), List.of(4.0, 5.0, 3.0, 6.0, 4.0, 5.0, 4.0, 3.0), 0.95, true)),
                new AnalysisArtifact("ana-0002-fmea", AnalysisKind.FMEA, "m-fmea", "FMEA กระบวนการทดสอบ R3", List.of("cause-0002-1"), ANALYST,
                        now.minusDays(48), new FmeaData(List.of(
                        new FmeaItem("f1", "ไม่ทดสอบ regression โมดูลหลัก", "defect เดิมกลับมา", "ไม่มี automation", 8, "ลูกค้าพบ defect ซ้ำ",
                                7, "เกิดเกือบทุก release", 6, "ตรวจพบช้าใน UAT"),
                        new FmeaItem("f2", "ข้อมูลทดสอบไม่ครบ", "ไม่พบ edge case", "ไม่มี test data management", 5, "กระทบบางฟังก์ชัน",
                                4, "พบบางครั้ง", 4, "ตรวจพบได้จาก review"),
                        new FmeaItem("f3", "คำนวณภาษีผิดในใบแจ้งหนี้", "ลูกค้าถูกเรียกเก็บเงินผิด", "สูตรไม่ผ่าน review", 10,
                                "กระทบการเงินและกฎหมาย", 2, "เกิดน้อย", 3, "มี reconciliation รายวัน"))))));
        CorrectiveAction a1 = action("act-0002-1", "cause-0002-1", "สร้าง regression test อัตโนมัติสำหรับโมดูลหลัก", OWNER, -5,
                ActionStatus.IN_PROGRESS, kpi("Escaped defects ต่อ release", 9.0, 4.0, KpiComparator.LTE), 30);
        CorrectiveAction a2 = action("act-0002-2", "cause-0002-1", "เพิ่มขั้นตอน review test case กับ RTM", ANALYST, 3,
                ActionStatus.PLANNED, kpi("ความครอบคลุม requirement (%)", 70.0, 95.0, KpiComparator.GTE), 30);
        r.setActions(new ArrayList<>(List.of(a1, a2)));
        c.setCostItems(List.of(new CostItem("cost-0002-1", CostType.PROBLEM, "แก้ defect ที่หลุดถึง UAT (ชั่วโมงคน)", 120, 800, null),
                new CostItem("cost-0002-2", CostType.ACTION, "พัฒนา regression test (ชั่วโมงคน)", 60, 800, "act-0002-1")));
        history(c, 60, DRAFT, SUBMITTED, REPORTER, null);
        history(c, 55, SUBMITTED, TRIAGED, PM, null);
        history(c, 52, TRIAGED, ANALYZING, ANALYST, null);
        history(c, 45, ANALYZING, CAUSE_CONFIRMED, ANALYST, null);
        history(c, 40, CAUSE_CONFIRMED, ACTION_PLANNED, ANALYST, null);
        history(c, 35, ACTION_PLANNED, ACTION_APPROVED, PM, null);
        history(c, 30, ACTION_APPROVED, IN_PROGRESS, ANALYST, null);
        return c;
    }

    /**
     * CAR ปิดแล้ว ตรวจประสิทธิผลผ่าน (อยู่ในช่วงติดตาม) + Bottleneck + ต้นทุน + บทเรียน.
     *
     * @return CAR
     */
    Car car3() {
        Car c = base("car-0003", "CAR-2026-0003", "เวลาตอบกลับลูกค้าเกิน SLA", CarLevel.PROJECT, "PRJ-BETA",
                ANALYST, REPORTER, "QA", "Customer Support", Priority.MEDIUM, 110);
        c.setProblemCollection(new ProblemCollection("ไตรมาส 2", null, null, "Problem", "of-schedule", null,
                "เวลาตอบกลับ ticket เฉลี่ย 30 ชั่วโมง เกิน SLA 24 ชั่วโมง", null));
        c.setEvidence(List.of(ev("รายงาน SLA ไตรมาส 2", "https://example.com/sla-q2", null, REPORTER, 109)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(new ProblemCandidate("pc-0003-1", 1, "ticket รอคัดแยกนาน", null, 40, 1, "ระบบ ticket"),
                new ProblemCandidate("pc-0003-2", 2, "ข้อมูลจากลูกค้าไม่ครบ", null, 15, 1, "ระบบ ticket")));
        r.setSelectionHistory(List.of(approvedSel("sel-0003", List.of("pc-0003-1"), Role.PM, PM, 105, "อันดับ 1 คิดเป็น 73% ของ ticket ที่ล่าช้า")));
        Cause cause = cause("cause-0003-1", "ขั้นตอนคัดแยก ticket เป็นคอขวด (คิวยาวและรอนาน)", "Method", ANALYST, List.of("m-bottleneck"),
                CauseStatus.CONFIRMED, EPG, 95);
        cause.setAnalysisIds(List.of("ana-0003-bn"));
        cause.setEvidence(List.of(ev("ผล Bottleneck Analysis", null, "m-bottleneck", ANALYST, 96)));
        r.setCauses(new ArrayList<>(List.of(cause)));
        r.setAnalyses(List.of(new AnalysisArtifact("ana-0003-bn", AnalysisKind.BOTTLENECK, "m-bottleneck", "ขั้นตอนการจัดการ ticket",
                List.of("cause-0003-1"), ANALYST, now.minusDays(96), new BottleneckData(List.of(
                new BottleneckData.BottleneckStep("รับ ticket", 10, 30, 2),
                new BottleneckData.BottleneckStep("คัดแยก", 20, 900, 35),
                new BottleneckData.BottleneckStep("แก้ไข", 240, 300, 8),
                new BottleneckData.BottleneckStep("ตอบกลับลูกค้า", 15, 60, 3))))));
        CorrectiveAction a = action("act-0003-1", "cause-0003-1", "ตั้งกฎคัดแยกอัตโนมัติและเวรคัดแยกรายวัน", OWNER, -40,
                ActionStatus.VERIFIED_PASS, kpi("เวลาตอบกลับเฉลี่ย (ชั่วโมง)", 30.0, 24.0, KpiComparator.LTE), 90);
        a.setStartedAt(now.minusDays(80));
        a.setCompletedAt(now.minusDays(45));
        a.setChecks(List.of(new EffectivenessCheck("chk-0003-1", 18.5, 220, "ระบบ ticket (สมมติ)", true, "วัดผล 4 สัปดาห์หลังดำเนินการ",
                List.of(), ANALYST, now.minusDays(25), true, Verdict.PASS, EPG, now.minusDays(22), "ผ่านเกณฑ์ชัดเจน", List.of())));
        a.setStandardize(true);
        r.setActions(new ArrayList<>(List.of(a)));
        r.setClosed(true);
        r.setCloseReason("ปิด CAR: ทุกมาตรการผ่านการตรวจประสิทธิผล");
        c.setLessonsLearned("การวัดเวลารอของแต่ละขั้นตอนช่วยชี้คอขวดได้ชัดกว่าการดูเวลารวม; กฎคัดแยกอัตโนมัติลดเวลารอได้มากโดยไม่ต้องเพิ่มคน");
        c.setCostItems(List.of(new CostItem("cost-0003-1", CostType.PROBLEM, "ค่าปรับ SLA ต่อเดือน", 3, 15000, null),
                new CostItem("cost-0003-2", CostType.ACTION, "ตั้งค่ากฎอัตโนมัติ (ชั่วโมงคน)", 24, 800, "act-0003-1")));
        c.setRecurrenceChecks(List.of(new RecurrenceCheck("rec-0003-1", now.minusDays(10).toLocalDate(), false,
                "SLA เฉลี่ย 19 ชั่วโมง ไม่พบการเกิดซ้ำ", null, ANALYST, now.minusDays(10))));
        c.setClosedAt(now.minusDays(20));
        history(c, 110, DRAFT, SUBMITTED, REPORTER, null);
        history(c, 105, SUBMITTED, TRIAGED, PM, null);
        history(c, 100, TRIAGED, ANALYZING, ANALYST, null);
        history(c, 95, ANALYZING, CAUSE_CONFIRMED, ANALYST, null);
        history(c, 92, CAUSE_CONFIRMED, ACTION_PLANNED, ANALYST, null);
        history(c, 90, ACTION_PLANNED, ACTION_APPROVED, PM, null);
        history(c, 88, ACTION_APPROVED, IN_PROGRESS, ANALYST, null);
        history(c, 45, IN_PROGRESS, EFFECTIVENESS_CHECK, ANALYST, null);
        history(c, 20, EFFECTIVENESS_CHECK, CLOSED, EPG, null);
        return c;
    }

    /**
     * CAR ที่ตรวจประสิทธิผลไม่ผ่าน แล้วเปิดรอบวิเคราะห์ที่ 2 (รอบเดิมเก็บไว้ครบ).
     *
     * @return CAR
     */
    Car car4() {
        Car c = base("car-0004", "CAR-2026-0004", "Build ล้มเหลวบ่อยหลัง merge", CarLevel.PROJECT, "PRJ-ALPHA",
                ANALYST, OWNER, "Dev", "Build & Deployment", Priority.MEDIUM, 90);
        c.setProblemCollection(new ProblemCollection("Sprint 10–14", null, null, "Problem", "of-defect", null,
                "build บน main ล้มเหลว 35% ของการ merge ทำให้ทีมเสียเวลาแก้ไขรายวัน", null));
        c.setEvidence(List.of(ev("CI dashboard", "https://example.com/ci", null, OWNER, 89)));
        AnalysisRound r1 = c.currentRound();
        r1.setProblemCandidates(List.of(new ProblemCandidate("pc-0004-1", 1, "conflict ของ dependency", null, 20, 1, "CI log"),
                new ProblemCandidate("pc-0004-2", 2, "test ไม่เสถียร (flaky)", null, 12, 1, "CI log")));
        r1.setSelectionHistory(List.of(approvedSel("sel-0004", List.of("pc-0004-1"), Role.PM, PM, 85, "อันดับ 1 คิดเป็น 62.5%")));
        Cause cause = cause("cause-0004-1", "ไม่มีการล็อกเวอร์ชัน dependency", "Material", ANALYST, List.of("m-odc"),
                CauseStatus.CONFIRMED, ADMIN, 75);
        cause.setEvidence(List.of(ev("ผลจัดประเภท ODC ของ build failure", null, "m-odc", ANALYST, 76)));
        r1.setCauses(new ArrayList<>(List.of(cause)));
        CorrectiveAction a = action("act-0004-1", "cause-0004-1", "ล็อกเวอร์ชัน dependency ด้วย lock file", OWNER, -30,
                ActionStatus.VERIFIED_FAIL, kpi("อัตรา build ล้มเหลว (%)", 35.0, 10.0, KpiComparator.LTE), 70);
        a.setCompletedAt(now.minusDays(32));
        a.setChecks(List.of(new EffectivenessCheck("chk-0004-1", 28.0, 60, "CI dashboard (สมมติ)", true, "ลดลงเล็กน้อย", List.of(), ANALYST,
                now.minusDays(15), false, Verdict.FAIL, ADMIN, now.minusDays(14), "ยังไม่ถึงเกณฑ์ สาเหตุอาจไม่ใช่ dependency อย่างเดียว", List.of())));
        r1.setActions(new ArrayList<>(List.of(a)));
        r1.setClosed(true);
        r1.setCloseReason("ตรวจประสิทธิผลไม่ผ่าน: อัตราล้มเหลวยัง 28%");
        AnalysisRound r2 = new AnalysisRound();
        r2.setNumber(2);
        r2.setOpenedAt(now.minusDays(13));
        r2.setOpenReason("ตรวจประสิทธิผลไม่ผ่าน ย้อนกลับไปวิเคราะห์ใหม่: อัตราล้มเหลวยัง 28%");
        r2.setProblemCandidates(r1.getProblemCandidates());
        r2.setSelectionHistory(r1.getSelectionHistory());
        Cause h = cause("cause-0004-2", "test ที่ไม่เสถียรทำให้ build ล้ม (สมมติฐาน)", "Method", ANALYST, List.of("m-fishbone", "m-5whys"),
                CauseStatus.HYPOTHESIS, null, 0);
        h.setAnalysisIds(List.of("ana-0004-fish", "ana-0004-why"));
        r2.setCauses(new ArrayList<>(List.of(h)));
        r2.setAnalyses(List.of(
                new AnalysisArtifact("ana-0004-fish", AnalysisKind.FISHBONE, "m-fishbone", "Fishbone build failure", List.of("cause-0004-2"), ANALYST,
                        now.minusDays(12), new FishboneData("build ล้มเหลวหลัง merge", List.of(
                        new FishboneData.FishboneCategory("Man", List.of("ไม่รัน test ก่อน push")),
                        new FishboneData.FishboneCategory("Method", List.of("test พึ่งเวลาจริง", "ไม่มี retry policy")),
                        new FishboneData.FishboneCategory("Machine", List.of("runner ทรัพยากรไม่พอ")),
                        new FishboneData.FishboneCategory("Material", List.of("dependency ไม่ล็อก (แก้แล้ว)")),
                        new FishboneData.FishboneCategory("Measurement", List.of("ไม่มีสถิติ flaky test")),
                        new FishboneData.FishboneCategory("Environment", List.of("ใช้ฐานข้อมูลร่วมกัน"))))),
                new AnalysisArtifact("ana-0004-why", AnalysisKind.FIVE_WHYS, "m-5whys", "5 Whys build failure", List.of("cause-0004-2"), ANALYST,
                        now.minusDays(12), new FiveWhysData("build ล้มเหลวหลัง merge", List.of("test บางตัวล้มแบบสุ่ม",
                        "test พึ่งลำดับการรัน", "ใช้ฐานข้อมูลทดสอบร่วมกัน", "ไม่มีการแยก test data", "ไม่มีมาตรฐานการเขียน integration test"),
                        "ไม่มีมาตรฐานการแยก test data"))));
        c.setRounds(List.of(r1, r2));
        history(c, 90, DRAFT, SUBMITTED, OWNER, null);
        history(c, 85, SUBMITTED, TRIAGED, PM, null);
        history(c, 80, TRIAGED, ANALYZING, ANALYST, null);
        history(c, 75, ANALYZING, CAUSE_CONFIRMED, ANALYST, null);
        history(c, 73, CAUSE_CONFIRMED, ACTION_PLANNED, ANALYST, null);
        history(c, 72, ACTION_PLANNED, ACTION_APPROVED, PM, null);
        history(c, 71, ACTION_APPROVED, IN_PROGRESS, ANALYST, null);
        history(c, 31, IN_PROGRESS, EFFECTIVENESS_CHECK, ANALYST, null);
        StatusChange back = new StatusChange(EFFECTIVENESS_CHECK, ANALYZING, now.minusDays(13), ADMIN, "อัตราล้มเหลวยัง 28% ไม่ถึงเกณฑ์ 10%", 2);
        c.getStatusHistory().add(back);
        c.setStatus(ANALYZING);
        c.setPreviousStatus(EFFECTIVENESS_CHECK);
        return c;
    }

    /**
     * CAR ที่พักไว้ (On Hold) ค้างนาน และเลยวันที่คาดว่าจะทบทวน.
     *
     * @return CAR
     */
    Car car5() {
        Car c = base("car-0005", "CAR-2026-0005", "แผนโครงการคลาดเคลื่อนเกินเกณฑ์ (Schedule Variance)", CarLevel.ORGANIZATION, null,
                PM, PM, "PMO", "Project Planning", Priority.MEDIUM, 100);
        c.setProblemCollection(new ProblemCollection("FY2026 H1", null, null, "Problem", "of-schedule", null,
                "Schedule variance เฉลี่ย 22% เกินเกณฑ์องค์กร 10%", null));
        c.setEvidence(List.of(ev("รายงาน schedule variance", "https://example.com/sv", null, PM, 99)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(new ProblemCandidate("pc-0005-1", 1, "ประมาณการไม่ใช้ข้อมูลในอดีต", null, 8, 1, "แบบประเมิน"),
                new ProblemCandidate("pc-0005-2", 2, "ขอบเขตเปลี่ยนโดยไม่ปรับแผน", null, 5, 1, "change log")));
        r.setSelectionHistory(List.of(approvedSel("sel-0005", List.of("pc-0005-1"), Role.EPG, EPG, 95, "อันดับ 1 และแก้ได้ระดับองค์กร")));
        Cause cause = cause("cause-0005-1", "ไม่มีฐานข้อมูลประมาณการจากโครงการเดิม", "Method", PM, List.of("m-stat-external"),
                CauseStatus.CONFIRMED, EPG, 80);
        cause.setAnalysisIds(List.of("ana-0005-ext"));
        cause.setEvidence(List.of(ev("ผล regression จาก Minitab", "https://example.com/minitab", "m-stat-external", PM, 81)));
        r.setCauses(new ArrayList<>(List.of(cause)));
        r.setAnalyses(List.of(new AnalysisArtifact("ana-0005-ext", AnalysisKind.EXTERNAL, "m-stat-external", "Regression: ขนาดโครงการ vs variance",
                List.of("cause-0005-1"), PM, now.minusDays(81), new ExternalResultData("Multiple regression", "Minitab", 18, "2024–2026",
                "การไม่ใช้ข้อมูลอดีตสัมพันธ์กับ variance สูง", "ค่าสัมประสิทธิ์ของตัวแปร 'ไม่ใช้ข้อมูลอดีต' มีนัยสำคัญ", 0.03, 4.1, 15.8, true,
                "https://example.com/minitab"))));
        CorrectiveAction a = action("act-0005-1", "cause-0005-1", "จัดทำฐานข้อมูลประมาณการ (historical estimation DB)", PM, -20,
                ActionStatus.PLANNED, kpi("Schedule variance (%)", 22.0, 10.0, KpiComparator.LTE), 75);
        r.setActions(new ArrayList<>(List.of(a)));
        history(c, 100, DRAFT, SUBMITTED, PM, null);
        history(c, 95, SUBMITTED, TRIAGED, EPG, null);
        history(c, 90, TRIAGED, ANALYZING, PM, null);
        history(c, 80, ANALYZING, CAUSE_CONFIRMED, PM, null);
        history(c, 75, CAUSE_CONFIRMED, ACTION_PLANNED, PM, null);
        history(c, 45, ACTION_PLANNED, ON_HOLD, EPG, "รองบประมาณปีถัดไป");
        c.setHold(new HoldInfo("รองบประมาณปีถัดไป", now.minusDays(5).toLocalDate(), now.minusDays(45), EPG));
        c.setStatus(ON_HOLD);
        c.setPreviousStatus(ACTION_PLANNED);
        return c;
    }

    /**
     * CAR ที่ไม่รับดำเนินการ (Rejected).
     *
     * @return CAR
     */
    Car car6() {
        Car c = base("car-0006", "CAR-2026-0006", "ข้อร้องเรียนการพิมพ์ใบเสร็จไม่ออก", CarLevel.PROJECT, "PRJ-GAMMA",
                REPORTER, REPORTER, "QA", "Customer Support", Priority.LOW, 40);
        c.setProblemCollection(new ProblemCollection(null, null, null, "Problem", null, null,
                "ลูกค้า 1 รายแจ้งพิมพ์ใบเสร็จไม่ออก", null));
        c.setEvidence(List.of(ev("ticket #4521 (สมมติ)", "https://example.com/ticket-4521", null, REPORTER, 39)));
        c.setRejectReason("เป็น incident รายครั้งจากเครื่องพิมพ์ของลูกค้า ไม่ใช่ปัญหากระบวนการ ส่งต่อทีม support");
        history(c, 40, DRAFT, SUBMITTED, REPORTER, null);
        history(c, 38, SUBMITTED, REJECTED, EPG, c.getRejectReason());
        return c;
    }

    /**
     * CAR ที่ปิดแล้วพบการเกิดซ้ำในช่วงติดตาม จึง Reopen เป็นรอบที่ 2 + ODC.
     *
     * @return CAR
     */
    Car car7() {
        Car c = base("car-0007", "CAR-2026-0007", "Defect ด้าน Interface ระหว่างระบบเกิดซ้ำ", CarLevel.ORGANIZATION, null,
                ANALYST, OWNER, "Dev", "Peer Review", Priority.CRITICAL, 120);
        c.setProblemCollection(new ProblemCollection("Q1–Q2", null, null, "Defect", "of-defect", null,
                "defect ประเภท Interface คิดเป็น 40% ของ defect ทั้งหมดในการเชื่อมต่อระบบ", null));
        c.setEvidence(List.of(ev("defect log Q1–Q2", "https://example.com/defects-q", null, OWNER, 119)));
        AnalysisRound r1 = c.currentRound();
        r1.setProblemCandidates(List.of(new ProblemCandidate("pc-0007-1", 1, "สัญญา API ไม่ชัด", null, 25, 1, "defect log"),
                new ProblemCandidate("pc-0007-2", 2, "ไม่มี contract test", null, 18, 1, "defect log")));
        r1.setSelectionHistory(List.of(approvedSel("sel-0007", List.of("pc-0007-1", "pc-0007-2"), Role.EPG, EPG, 115,
                "สองอันดับเกี่ยวข้องกันและรวมเป็น 100%")));
        r1.setAnalyses(List.of(new AnalysisArtifact("ana-0007-odc", AnalysisKind.ODC, "m-odc", "ODC ของ defect ด้าน interface", List.of("cause-0007-1"),
                ANALYST, now.minusDays(110), new OdcData(List.of(
                new OdcData.OdcRecord("D-101", "Interface", "Lateral Compatibility", "Function Test", "Capability"),
                new OdcData.OdcRecord("D-102", "Interface", "Interaction", "System Test", "Reliability"),
                new OdcData.OdcRecord("D-103", "Checking", "Coverage", "Unit Test", "Capability"),
                new OdcData.OdcRecord("D-104", "Interface", "Lateral Compatibility", "System Test", "Integrity"),
                new OdcData.OdcRecord("D-105", "Assignment", "Logic/Flow", "Code Inspection", "Maintainability"))))));
        Cause cause = cause("cause-0007-1", "ไม่มี contract test ระหว่างระบบ", "Method", ANALYST, List.of("m-odc"), CauseStatus.CONFIRMED, EPG, 105);
        cause.setAnalysisIds(List.of("ana-0007-odc"));
        cause.setEvidence(List.of(ev("ผล ODC", null, "m-odc", ANALYST, 106)));
        r1.setCauses(new ArrayList<>(List.of(cause)));
        CorrectiveAction a = action("act-0007-1", "cause-0007-1", "เพิ่ม contract test ใน pipeline", OWNER, -60, ActionStatus.VERIFIED_PASS,
                kpi("defect ด้าน interface ต่อ release", 10.0, 4.0, KpiComparator.LTE), 100);
        a.setChecks(List.of(new EffectivenessCheck("chk-0007-1", 3.0, 40, "defect log", true, null, List.of(), ANALYST, now.minusDays(42), true,
                Verdict.PASS, EPG, now.minusDays(41), "ผ่านเกณฑ์", List.of())));
        r1.setActions(new ArrayList<>(List.of(a)));
        r1.setClosed(true);
        r1.setCloseReason("ปิด CAR: ทุกมาตรการผ่านการตรวจประสิทธิผล");
        c.setRecurrenceChecks(List.of(new RecurrenceCheck("rec-0007-1", now.minusDays(8).toLocalDate(), true,
                "พบ defect interface 7 รายการใน release ล่าสุด จากระบบใหม่ที่ไม่มี contract test", "https://example.com/defects-latest", OWNER, now.minusDays(8))));
        Evidence reopenEv = ev("defect log release ล่าสุด", "https://example.com/defects-latest", null, EPG, 7);
        c.setReopenHistory(List.of(new ReopenRecord(now.minusDays(7), EPG, "พบการเกิดซ้ำภายในช่วงติดตาม 60 วัน", List.of(reopenEv), 2)));
        AnalysisRound r2 = new AnalysisRound();
        r2.setNumber(2);
        r2.setOpenedAt(now.minusDays(7));
        r2.setOpenReason("Reopen: พบการเกิดซ้ำภายในช่วงติดตาม 60 วัน");
        r2.setProblemCandidates(r1.getProblemCandidates());
        r2.setSelectionHistory(r1.getSelectionHistory());
        c.setRounds(List.of(r1, r2));
        c.setRecurring(true);
        history(c, 120, DRAFT, SUBMITTED, OWNER, null);
        history(c, 115, SUBMITTED, TRIAGED, EPG, null);
        history(c, 112, TRIAGED, ANALYZING, ANALYST, null);
        history(c, 105, ANALYZING, CAUSE_CONFIRMED, ANALYST, null);
        history(c, 102, CAUSE_CONFIRMED, ACTION_PLANNED, ANALYST, null);
        history(c, 101, ACTION_PLANNED, ACTION_APPROVED, EPG, null);
        history(c, 100, ACTION_APPROVED, IN_PROGRESS, ANALYST, null);
        history(c, 50, IN_PROGRESS, EFFECTIVENESS_CHECK, ANALYST, null);
        history(c, 40, EFFECTIVENESS_CHECK, CLOSED, EPG, null);
        c.getStatusHistory().add(new StatusChange(CLOSED, ANALYZING, now.minusDays(7), EPG, "พบการเกิดซ้ำภายในช่วงติดตาม 60 วัน", 2));
        c.setStatus(ANALYZING);
        c.setPreviousStatus(CLOSED);
        return c;
    }

    /**
     * CAR ร่าง.
     *
     * @return CAR
     */
    Car car8() {
        Car c = base("car-0008", "CAR-2026-0008", "Requirement เปลี่ยนบ่อยหลัง sign-off", CarLevel.PROJECT, "PRJ-BETA",
                ANALYST, REPORTER, "QA", "Requirement", Priority.MEDIUM, 3);
        c.setProblemCollection(new ProblemCollection(null, null, null, "Problem", null, null, null, null));
        return c;
    }

    /**
     * CAR ส่งแล้ว รออนุมัติการคัดเลือกปัญหา + Bottleneck.
     *
     * @return CAR
     */
    Car car9() {
        Car c = base("car-0009", "CAR-2026-0009", "Deployment ใช้เวลานานเกินหน้าต่างที่อนุมัติ", CarLevel.PROJECT, "PRJ-GAMMA",
                OWNER, OWNER, "Infra", "Build & Deployment", Priority.HIGH, 10);
        c.setProblemCollection(new ProblemCollection("3 เดือนล่าสุด", null, null, "Problem", "of-schedule", null,
                "การ deploy ใช้เวลาเฉลี่ย 5 ชั่วโมง เกินหน้าต่าง 3 ชั่วโมง", null));
        c.setEvidence(List.of(ev("บันทึก deployment", "https://example.com/deploy-log", null, OWNER, 9)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(new ProblemCandidate("pc-0009-1", 1, "รอการอนุมัติ change", null, 12, 1, "change log"),
                new ProblemCandidate("pc-0009-2", 2, "migration ฐานข้อมูลช้า", null, 8, 2, "deploy log"),
                new ProblemCandidate("pc-0009-3", 3, "ทดสอบหลัง deploy ทำมือ", null, 6, 1, "deploy log")));
        r.setSelectionHistory(List.of(new ProblemSelection("sel-0009", 1, List.of("pc-0009-1"), Role.PM, null, null,
                "เลือกปัญหาเพื่อดำเนินการวิเคราะห์: รอการอนุมัติ change", "ลดเวลารอได้เร็วโดยไม่ต้องลงทุน", SelectionStatus.PENDING,
                now.minusDays(8), OWNER, null, List.of(), null)));
        r.setAnalyses(List.of(new AnalysisArtifact("ana-0009-bn", AnalysisKind.BOTTLENECK, "m-bottleneck", "ขั้นตอน deployment", List.of(), OWNER,
                now.minusDays(8), new BottleneckData(List.of(
                new BottleneckData.BottleneckStep("ขออนุมัติ change", 10, 90, 4),
                new BottleneckData.BottleneckStep("สำรองข้อมูล", 30, 5, 1),
                new BottleneckData.BottleneckStep("migration ฐานข้อมูล", 100, 0, 1),
                new BottleneckData.BottleneckStep("ทดสอบหลัง deploy", 60, 15, 2))))));
        history(c, 9, DRAFT, SUBMITTED, OWNER, null);
        return c;
    }

    /**
     * CAR ตรวจประสิทธิผล รอผู้ทบทวนตัดสิน.
     *
     * @return CAR
     */
    Car car10() {
        Car c = base("car-0010", "CAR-2026-0010", "Peer review comment ไม่ถูกปิดก่อน release", CarLevel.ORGANIZATION, null,
                ANALYST, REPORTER, "SEPG", "Peer Review", Priority.MEDIUM, 70);
        c.setProblemCollection(new ProblemCollection("PPB#4", null, null, "Problem", "of-review", null,
                "comment จาก peer review ค้างไม่ปิด 30% ก่อน release", "PPB#4"));
        c.setEvidence(List.of(ev("รายงาน review tool", "https://example.com/review-tool", null, REPORTER, 69)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(new ProblemCandidate("pc-0010-1", 1, "ไม่มีการติดตาม comment", null, 30, 1, "review tool")));
        r.setSelectionHistory(List.of(approvedSel("sel-0010", List.of("pc-0010-1"), Role.EPG, EPG, 65, "มีรายการเดียวและกระทบทุกโครงการ")));
        Cause cause = cause("cause-0010-1", "ไม่มี gate ตรวจ comment ค้างก่อน release", "Method", ANALYST, List.of("m-stat-compare"),
                CauseStatus.CONFIRMED, EPG, 55);
        cause.setEvidence(List.of(ev("เปรียบเทียบโครงการที่มี/ไม่มี gate", "https://example.com/gate-compare", "m-stat-compare", ANALYST, 56)));
        r.setCauses(new ArrayList<>(List.of(cause)));
        CorrectiveAction a = action("act-0010-1", "cause-0010-1", "เพิ่ม release gate: comment ค้างต้องเป็น 0", OWNER, -10,
                ActionStatus.DONE, kpi("comment ค้างก่อน release (%)", 30.0, 5.0, KpiComparator.LTE), 50);
        a.setCompletedAt(now.minusDays(12));
        a.setChecks(List.of(new EffectivenessCheck("chk-0010-1", 4.0, 25, "review tool (สมมติ)", true, "วัดผล 2 release", List.of(), ANALYST,
                now.minusDays(2), true, Verdict.PENDING, null, null, null,
                List.of("ขนาดตัวอย่าง (25) น้อยกว่าที่แนะนำ (30) ผลอาจไม่น่าเชื่อถือ"))));
        r.setActions(new ArrayList<>(List.of(a)));
        history(c, 70, DRAFT, SUBMITTED, REPORTER, null);
        history(c, 65, SUBMITTED, TRIAGED, EPG, null);
        history(c, 62, TRIAGED, ANALYZING, ANALYST, null);
        history(c, 55, ANALYZING, CAUSE_CONFIRMED, ANALYST, null);
        history(c, 53, CAUSE_CONFIRMED, ACTION_PLANNED, ANALYST, null);
        history(c, 52, ACTION_PLANNED, ACTION_APPROVED, EPG, null);
        history(c, 51, ACTION_APPROVED, IN_PROGRESS, ANALYST, null);
        history(c, 11, IN_PROGRESS, EFFECTIVENESS_CHECK, ANALYST, null);
        return c;
    }

    /**
     * CAR ปิดแล้วพ้นช่วงติดตาม (ใช้ทดสอบว่า Reopen ถูกบล็อก).
     *
     * @return CAR
     */
    Car car11() {
        Car c = base("car-0011", "CAR-2026-0011", "เอกสารส่งมอบไม่ครบ", CarLevel.PROJECT, "PRJ-BETA",
                PM, PM, "PMO", "Project Planning", Priority.LOW, 200);
        c.setProblemCollection(new ProblemCollection(null, null, null, "Problem", null, null, "เอกสารส่งมอบขาดคู่มือผู้ใช้ 3 โครงการ", null));
        c.setEvidence(List.of(ev("checklist ส่งมอบ", null, null, PM, 199)));
        AnalysisRound r = c.currentRound();
        r.setProblemCandidates(List.of(new ProblemCandidate("pc-0011-1", 1, "ไม่มี checklist ส่งมอบ", null, 3, 1, null)));
        r.setSelectionHistory(List.of(approvedSel("sel-0011", List.of("pc-0011-1"), Role.PM, PM, 195, "รายการเดียว")));
        Cause cause = cause("cause-0011-1", "ไม่มี checklist ส่งมอบมาตรฐาน", "Method", PM, List.of("m-pareto"), CauseStatus.CONFIRMED, EPG, 185);
        cause.setEvidence(List.of(ev("Pareto เอกสารที่ขาด", null, "m-pareto", PM, 186)));
        r.setCauses(new ArrayList<>(List.of(cause)));
        CorrectiveAction a = action("act-0011-1", "cause-0011-1", "จัดทำ checklist ส่งมอบมาตรฐาน", PM, -150, ActionStatus.VERIFIED_PASS,
                kpi("โครงการที่เอกสารไม่ครบ", 3.0, 0.0, KpiComparator.LTE), 180);
        a.setChecks(List.of(new EffectivenessCheck("chk-0011-1", 0.0, 5, "checklist", true, null, List.of(), PM, now.minusDays(125), true,
                Verdict.PASS, EPG, now.minusDays(122), null, List.of())));
        a.setStandardize(true);
        r.setActions(new ArrayList<>(List.of(a)));
        r.setClosed(true);
        c.setLessonsLearned("checklist ส่งมอบที่ผูกกับ gate ปิดโครงการช่วยป้องกันเอกสารขาดได้ทันที");
        c.setClosedAt(now.minusDays(120));
        history(c, 200, DRAFT, SUBMITTED, PM, null);
        history(c, 120, EFFECTIVENESS_CHECK, CLOSED, EPG, null);
        return c;
    }

    // ------------------------------------------------------------------------------------------------
    // ตัวช่วยสร้างข้อมูล
    // ------------------------------------------------------------------------------------------------

    /**
     * สร้าง CAR พื้นฐานพร้อมรอบวิเคราะห์ที่ 1.
     *
     * @param id          รหัส
     * @param code        CAR Code
     * @param name        ชื่อ
     * @param level       ระดับ
     * @param project     รหัสโครงการ
     * @param owner       เจ้าของ
     * @param reporter    ผู้รายงาน
     * @param team        ทีม
     * @param process     กระบวนการ
     * @param priority    ความสำคัญ
     * @param daysAgo     สร้างเมื่อกี่วันก่อน
     * @return CAR
     */
    private Car base(String id, String code, String name, CarLevel level, String project, String owner, String reporter,
                     String team, String process, Priority priority, int daysAgo) {
        Car c = new Car();
        c.setId(id);
        c.setCarCode(code);
        c.setCarName(name);
        c.setCarLevel(level);
        c.setProjectCode(project);
        c.setProjectName(project == null ? null : switch (project) {
            case "PRJ-ALPHA" -> "ระบบบริหารคลังสินค้า (สมมติ)";
            case "PRJ-BETA" -> "แอปบริการลูกค้า (สมมติ)";
            default -> "ระบบออกใบเสร็จ (สมมติ)";
        });
        c.setCarOwnerId(owner);
        c.setReporterId(reporter);
        c.setTeam(team);
        c.setProcess(process);
        c.setPriority(priority);
        c.setCreatedAt(now.minusDays(daysAgo));
        c.setUpdatedAt(now.minusDays(Math.max(0, daysAgo - 1)));
        c.setFollowUpDays(60);
        c.setVersion(1);
        AnalysisRound r = new AnalysisRound();
        r.setNumber(1);
        r.setOpenedAt(now.minusDays(daysAgo));
        r.setOpenReason("รอบวิเคราะห์แรก");
        c.setRounds(List.of(r));
        return c;
    }

    /**
     * เพิ่มประวัติสถานะและตั้งสถานะปัจจุบัน.
     *
     * @param c       CAR
     * @param daysAgo กี่วันก่อน
     * @param from    ต้นทาง
     * @param to      ปลายทาง
     * @param actor   ผู้กระทำ
     * @param reason  เหตุผล
     */
    private void history(Car c, int daysAgo, CarStatus from, CarStatus to, String actor, String reason) {
        c.getStatusHistory().add(new StatusChange(from, to, now.minusDays(daysAgo), actor, reason, c.currentRound().getNumber()));
        c.setPreviousStatus(from);
        c.setStatus(to);
        if (to == SUBMITTED) {
            c.setSubmittedAt(now.minusDays(daysAgo));
        }
    }

    /**
     * สร้างหลักฐาน.
     *
     * @param title    ชื่อ
     * @param url      ลิงก์
     * @param methodId วิธี
     * @param by       ผู้แนบ
     * @param daysAgo  กี่วันก่อน
     * @return หลักฐาน
     */
    private Evidence ev(String title, String url, String methodId, String by, int daysAgo) {
        return new Evidence(id("ev"), title, url, null, methodId, by, now.minusDays(daysAgo));
    }

    /**
     * สร้างการคัดเลือกที่อนุมัติแล้ว.
     *
     * @param id        รหัส
     * @param selected  ตัวเลือกที่เลือก
     * @param role      บทบาทผู้อนุมัติ
     * @param approver  ผู้อนุมัติ
     * @param daysAgo   กี่วันก่อน
     * @param rationale เหตุผล
     * @return การคัดเลือก
     */
    private ProblemSelection approvedSel(String id, List<String> selected, Role role, String approver, int daysAgo, String rationale) {
        return new ProblemSelection(id, 1, selected, role, approver, now.minusDays(daysAgo).toLocalDate(),
                "เลือกปัญหา " + selected.size() + " รายการตามผล Pareto", rationale, SelectionStatus.APPROVED,
                now.minusDays(daysAgo), approver, now.minusDays(daysAgo), List.of(), null);
    }

    /**
     * สร้างสาเหตุ.
     *
     * @param id          รหัส
     * @param desc        คำอธิบาย
     * @param category    หมวด
     * @param analyst     ผู้วิเคราะห์
     * @param methods     วิธี
     * @param status      สถานะ
     * @param confirmedBy ผู้ยืนยัน
     * @param daysAgo     ยืนยันเมื่อกี่วันก่อน
     * @return สาเหตุ
     */
    private Cause cause(String id, String desc, String category, String analyst, List<String> methods, CauseStatus status,
                        String confirmedBy, int daysAgo) {
        Cause c = new Cause();
        c.setId(id);
        c.setDescription(desc);
        c.setCategory(category);
        c.setAnalystId(analyst);
        c.setMethodIds(methods);
        c.setStatus(status);
        if (status == CauseStatus.CONFIRMED) {
            c.setConfirmedBy(confirmedBy);
            c.setConfirmedAt(now.minusDays(daysAgo));
            c.setRequestedAt(now.minusDays(daysAgo + 1));
        }
        return c;
    }

    /**
     * สร้างมาตรการ.
     *
     * @param id           รหัส
     * @param causeId      สาเหตุ
     * @param title        ชื่อ
     * @param owner        ผู้รับผิดชอบ
     * @param dueInDays    ครบกำหนดอีกกี่วัน (ติดลบ = ผ่านมาแล้ว)
     * @param status       สถานะ
     * @param kpi          เกณฑ์ KPI
     * @param approvedAgo  อนุมัติเมื่อกี่วันก่อน
     * @return มาตรการ
     */
    private CorrectiveAction action(String id, String causeId, String title, String owner, int dueInDays, ActionStatus status,
                                    KpiCriteria kpi, int approvedAgo) {
        CorrectiveAction a = new CorrectiveAction();
        a.setId(id);
        a.setCauseId(causeId);
        a.setTitle(title);
        a.setOwnerId(owner);
        a.setDueDate(LocalDate.from(now.plusDays(dueInDays)));
        a.setStatus(status);
        a.setKpi(kpi);
        a.setCreatedAt(now.minusDays(approvedAgo + 2));
        if (status != ActionStatus.PLANNED || approvedAgo < 75) {
            a.setApprovedBy(EPG);
            a.setApprovedAt(now.minusDays(approvedAgo));
        }
        if (status != ActionStatus.PLANNED) {
            a.setStartedAt(now.minusDays(Math.max(1, approvedAgo - 2)));
        }
        return a;
    }

    /**
     * สร้างเกณฑ์ KPI.
     *
     * @param name       ชื่อตัวชี้วัด
     * @param baseline   ค่าก่อน
     * @param target     เป้าหมาย
     * @param comparator ตัวเปรียบเทียบ
     * @return เกณฑ์
     */
    private static KpiCriteria kpi(String name, double baseline, double target, KpiComparator comparator) {
        return new KpiCriteria(name, name + " (นิยามเดียวกันก่อน–หลัง)", "ระบบงาน (สมมติ)", baseline, target, comparator, 20);
    }

    /**
     * สร้างรหัสเฉพาะใน seed.
     *
     * @param prefix คำนำหน้า
     * @return รหัส
     */
    private String id(String prefix) {
        return prefix + "-seed-" + (++seq);
    }
}
