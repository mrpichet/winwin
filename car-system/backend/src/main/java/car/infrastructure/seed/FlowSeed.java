package car.infrastructure.seed;

import car.domain.flow.CarFlow;
import car.domain.flow.CauseKind;
import car.domain.flow.ConfirmedCause;
import car.domain.flow.EffectivenessMeasure;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowScope;
import car.domain.flow.FlowSelection;
import car.domain.flow.ProblemGroup;
import car.domain.flow.ProblemGrouper;
import car.domain.flow.ProblemRecord;
import car.domain.flow.ScopeMode;
import car.domain.flow.Technique;
import car.domain.flow.rootcause.ItemSource;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseMethodType;
import car.domain.flow.rootcause.RootCauseRequest;
import car.domain.flow.rootcause.RootCauseState;
import car.domain.flow.rootcause.RuleBasedRootCauseGenerator;
import car.domain.model.CarLevel;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * ข้อมูลตัวอย่างของ CAR Flow: ทะเบียนปัญหา 3 โครงการ (ข้อมูลสมมติ) และ CAR Flow ที่ปิดแล้ว 1 รายการ.
 *
 * <ul>
 *   <li>PRJ-ALPHA / PRJ-BETA: ความถี่สูง เหมาะกับ Organization CAR และ Pareto</li>
 *   <li>PRJ-GAMMA: ความถี่ต่ำ (expected &lt; 5) ใช้สาธิตคำเตือนของ Hypothesis</li>
 *   <li>บางหมวดเขียนต่างกันเล็กน้อย (เช่น "Testing"/"testing") และบางรายการไม่มีหมวด เพื่อสาธิตการเสนอกลุ่ม</li>
 * </ul>
 */
final class FlowSeed {

    private FlowSeed() {
    }

    /**
     * ทะเบียนปัญหาตัวอย่าง (วันที่นับย้อนจากวันนี้).
     *
     * @param today วันอ้างอิง
     * @return บันทึกปัญหา
     */
    static List<ProblemRecord> problemRecords(LocalDate today) {
        // Step 1: (รหัส, ชื่อ, หมวด, โครงการ, รายละเอียด, ความถี่, น้ำหนัก, ย้อนหลังกี่วัน)
        return List.of(
                r("P-A01", "Requirement ไม่ชัดเจน", "Requirement", "PRJ-ALPHA", "เกณฑ์การยอมรับไม่ระบุ ทำให้ตีความต่างกัน", 14, 3, today, 12),
                r("P-A02", "ข้อกำหนดเปลี่ยนหลัง sign-off", "Requirement เปลี่ยน", "PRJ-ALPHA", "ลูกค้าขอเปลี่ยนหน้าจอหลังอนุมัติ", 9, 3, today, 40),
                r("P-A03", "Defect หลุดไป UAT", "Testing", "PRJ-ALPHA", "พบข้อบกพร่องการคำนวณสต็อกตอน UAT", 11, 4, today, 25),
                r("P-A04", "Test case ไม่ครอบคลุม", "testing", "PRJ-ALPHA", "ไม่มีกรณีทดสอบสำหรับสินค้าคืน", 6, 3, today, 70),
                r("P-A05", "Deploy ล้มเหลว", "Deployment", "PRJ-ALPHA", "สคริปต์ migration ล้มเหลวบน production", 5, 5, today, 55),
                r("P-A06", "Environment ทดสอบไม่พร้อม", "", "PRJ-ALPHA", "Environment ทดสอบใช้ไม่ได้ก่อน deploy", 3, 2, today, 100),
                r("P-A07", "ประมาณการงานต่ำกว่าจริง", "Estimation", "PRJ-ALPHA", "งาน interface ใช้เวลาเกินแผน 40%", 4, 2, today, 130),
                r("P-B01", "Requirement ตกหล่น", "Requirement", "PRJ-BETA", "ไม่มีข้อกำหนดเรื่องการแจ้งเตือน", 8, 3, today, 20),
                r("P-B02", "Code review ไม่ครบ", "Peer Review", "PRJ-BETA", "merge ก่อนได้รับการทบทวน", 7, 3, today, 35),
                r("P-B03", "Defect จาก regression", "Testing", "PRJ-BETA", "ฟีเจอร์เดิมเสียหลังแก้ bug", 9, 4, today, 60),
                r("P-B04", "Release note ไม่ครบ", "Documentation", "PRJ-BETA", "ไม่ระบุการเปลี่ยน API", 2, 1, today, 80),
                r("P-B05", "Deploy ผิด config", "Deployment", "PRJ-BETA", "ตั้งค่า endpoint ผิดเครื่อง", 4, 5, today, 150),
                r("P-G01", "ใบเสร็จพิมพ์ไม่ออก", "Printing", "PRJ-GAMMA", "เครื่องพิมพ์สาขาไม่รองรับฟอนต์", 3, 4, today, 30),
                r("P-G02", "รูปแบบใบเสร็จผิด", "Printing", "PRJ-GAMMA", "ตำแหน่งเลขภาษีเลื่อน", 2, 3, today, 45),
                r("P-G03", "ตอบลูกค้าช้า", "Support", "PRJ-GAMMA", "ตั๋วแจ้งปัญหาค้างเกิน SLA", 2, 2, today, 50),
                r("P-G04", "Requirement ภาษีไม่ชัด", "Requirement", "PRJ-GAMMA", "สูตรภาษีไม่ระบุกรณีปัดเศษ", 1, 3, today, 58));
    }

    private static ProblemRecord r(String id, String name, String category, String project, String desc, int freq,
                                   double weight, LocalDate today, int daysAgo) {
        return new ProblemRecord(id, name, category, project, desc, freq, weight, today.minusDays(daysAgo));
    }

    /**
     * CAR Flow ระดับโครงการ (PRJ-BETA) ที่ผ่านครบ 9 ขั้นแล้ว — หมวด Requirement.
     *
     * @param records ทะเบียนปัญหา
     * @param now     เวลาอ้างอิง
     * @return CAR Flow
     */
    static CarFlow completedFlow(List<ProblemRecord> records, OffsetDateTime now) {
        // Step 1: ขั้นที่ 1–3 ขอบเขต ปัญหา และกลุ่มที่ระบบเสนอ
        FlowScope scope = new FlowScope(CarLevel.PROJECT, ScopeMode.PROJECTS, List.of("PRJ-BETA"), null, null);
        List<FlowProblem> problems = records.stream().filter(scope::includes).map(FlowProblem::of).toList();
        List<ProblemGroup> groups = ProblemGrouper.suggest(problems, "g");
        Map<String, Double> weights = new HashMap<>();
        groups.forEach(g -> weights.put(g.id(), 3.0));
        ProblemGroup req = groups.stream().filter(g -> g.name().equals("Requirement")).findFirst().orElse(groups.getFirst());
        // Step 2: ขั้นที่ 5–6 เลือกหมวดและสร้างสาเหตุด้วยระบบกฎ
        RootCauseAnalysis rc = new RuleBasedRootCauseGenerator().generate(
                new RootCauseRequest(RootCauseMethodType.FIVE_WHYS, req.name(), List.of("Requirement ตกหล่น"), List.of()));
        // Step 3: ขั้นที่ 7–9 สาเหตุ มาตรการ และผลตรวจ
        List<ConfirmedCause> causes = List.of(
                new ConfirmedCause("c-1", "ไม่มีขั้นตอนยืนยันและ sign-off ความต้องการก่อนพัฒนา", CauseKind.OCCURRENCE, "rc-1"),
                new ConfirmedCause("c-2", "ไม่มี checklist ทบทวนความครบถ้วนของ requirement", CauseKind.ESCAPE, null));
        List<FlowAction> actions = List.of(new FlowAction("a-1", "เพิ่มขั้นตอน sign-off ความต้องการ",
                "ใช้แบบฟอร์มเกณฑ์การยอมรับและให้ลูกค้าลงนามก่อนเริ่ม sprint", SeedData.ANALYST,
                now.toLocalDate().minusDays(10), List.of("c-1", "c-2")));
        EffectivenessResult eff = new EffectivenessResult(List.of(
                new EffectivenessMeasure("m-1", "Requirement defect ต่อ release", 8, 3, true)),
                now.toLocalDate().minusDays(2), "จำนวนปัญหาด้าน requirement ลดลงชัดเจน");
        OffsetDateTime created = now.minusDays(30);
        return new CarFlow("flow-seed-0001", "FLOW-" + now.getYear() + "-0001", "ลดปัญหา Requirement ของแอปบริการลูกค้า",
                scope, Technique.PARETO, 0.05, problems, CarFlow.DEFAULT_COLUMNS, groups, weights,
                new FlowSelection(req.id(), req.id(), true, null),
                new RootCauseState(rc, rc, ItemSource.SYSTEM_RULE, null, created), causes, actions, true, eff, 9, 1,
                SeedData.ANALYST, created, now.minusDays(2));
    }
}
