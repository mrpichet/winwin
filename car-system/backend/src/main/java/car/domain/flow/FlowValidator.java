package car.domain.flow;

import car.domain.error.FieldError;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * ตรวจข้อมูลของแต่ละขั้น — ผู้ใช้ไปขั้นถัดไปไม่ได้ถ้าข้อมูลขั้นปัจจุบันไม่ครบ (ตรวจทั้ง frontend และ backend).
 */
public final class FlowValidator {

    /** จำนวนปัญหาสูงสุดในตาราง */
    public static final int MAX_PROBLEMS = 500;
    /** ความยาวชื่อสูงสุด */
    public static final int MAX_NAME = 200;
    /** ความยาวรายละเอียดสูงสุด */
    public static final int MAX_TEXT = 2000;
    /** น้ำหนักต่ำสุด/สูงสุด */
    public static final double MIN_WEIGHT = 1;
    /** น้ำหนักสูงสุด */
    public static final double MAX_WEIGHT = 10;

    private FlowValidator() {
    }

    /**
     * ตรวจว่าบันทึกขั้นนี้ได้หรือไม่ (ต้องผ่านขั้นก่อนหน้าแล้ว).
     *
     * @param flow CAR Flow
     * @param step ขั้นที่จะบันทึก
     * @return ข้อผิดพลาด (ว่าง = ผ่าน)
     */
    public static List<FieldError> reachable(CarFlow flow, FlowStep step) {
        // Step 1: ขั้น N ต้องผ่านขั้น N−1 มาก่อน
        if (flow.completedStep() < step.number() - 1) {
            FlowStep previous = FlowStep.values()[flow.completedStep()];
            return List.of(new FieldError("step", "กรุณาทำขั้นที่ " + previous.number() + " (" + previous.thaiLabel()
                    + ") ให้เสร็จก่อน"));
        }
        return List.of();
    }

    /**
     * ขั้นที่ 1: ชื่อ CAR และเทคนิค (ขอบเขตตรวจด้วย {@link FlowScope#validate}).
     *
     * @param title     ชื่อ CAR
     * @param technique เทคนิค
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> scope(String title, Technique technique) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: ชื่อและเทคนิคต้องมี
        required(e, "title", title, "ชื่อ CAR", MAX_NAME);
        if (technique == null) {
            e.add(new FieldError("technique", "กรุณาเลือกเทคนิค (Pareto หรือ Hypothesis)"));
        }
        return e;
    }

    /**
     * ขั้นที่ 2: ตารางปัญหา.
     *
     * @param problems     ปัญหา
     * @param columnOrder  ลำดับคอลัมน์
     * @param scope        ขอบเขต (ปัญหาต้องอยู่ในโครงการของขอบเขตเมื่อเลือกแบบโครงการ)
     * @param knownProjects โครงการที่มีอยู่จริง
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> problems(List<FlowProblem> problems, List<String> columnOrder, FlowScope scope,
                                            List<String> knownProjects) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: ต้องมีอย่างน้อย 1 ปัญหา และไม่เกินขีดจำกัด
        if (problems == null || problems.isEmpty()) {
            e.add(new FieldError("problems", "ต้องมีปัญหาอย่างน้อย 1 รายการ"));
            return e;
        }
        if (problems.size() > MAX_PROBLEMS) {
            e.add(new FieldError("problems", "ปัญหาต้องไม่เกิน " + MAX_PROBLEMS + " รายการ"));
        }
        // Step 2: ลำดับคอลัมน์ต้องเป็นชุดคอลัมน์มาตรฐานครบและไม่ซ้ำ (รองรับทั้ง 7 คอลัมน์เดิมและ 8 คอลัมน์ที่เพิ่ม metricValue)
        if (columnOrder != null && !columnOrder.isEmpty()) {
            Set<String> cols = new HashSet<>(columnOrder);
            boolean matchesLegacy = columnOrder.size() == CarFlow.DEFAULT_COLUMNS.size()
                    && cols.containsAll(CarFlow.DEFAULT_COLUMNS);
            boolean matchesExtended = columnOrder.size() == CarFlow.EXTENDED_COLUMNS.size()
                    && cols.containsAll(CarFlow.EXTENDED_COLUMNS);
            if (!matchesLegacy && !matchesExtended) {
                e.add(new FieldError("columnOrder", "ลำดับคอลัมน์ต้องมีคอลัมน์มาตรฐานครบทุกคอลัมน์"));
            }
        }
        // Step 3: ตรวจทีละแถว
        Set<String> ids = new HashSet<>();
        Set<ProblemDuplicateKey> duplicateKeys = new HashSet<>();
        for (int i = 0; i < problems.size(); i++) {
            FlowProblem p = problems.get(i);
            String f = "problems[" + i + "]";
            if (p.id() == null || p.id().isBlank() || p.id().length() > 50 || !ids.add(p.id())) {
                e.add(new FieldError(f + ".id", "รหัสปัญหาว่าง ยาวเกิน หรือซ้ำ"));
            }
            boolean hasName = p.name() != null && !p.name().isBlank();
            if (hasName && !duplicateKeys.add(ProblemDuplicateKey.of(p))) {
                e.add(new FieldError(f + ".name", "ข้อมูลซ้ำกับรายการเดิมหรือแถวอื่นในไฟล์"));
            }
            if (p.name() != null && p.name().length() > MAX_TEXT) {
                e.add(new FieldError(f + ".name", "ชื่อปัญหาต้องไม่เกิน " + MAX_TEXT + " ตัวอักษร"));
            }
            if (p.category() != null && p.category().length() > MAX_NAME) {
                e.add(new FieldError(f + ".category", "หมวดต้องไม่เกิน " + MAX_NAME + " ตัวอักษร"));
            }
            if (p.projectCode() == null || !knownProjects.contains(p.projectCode())) {
                e.add(new FieldError(f + ".projectCode", "กรุณาเลือกโครงการที่มีอยู่จริง"));
            } else if (scope.mode() == ScopeMode.PROJECTS && !scope.projectCodes().contains(p.projectCode())) {
                e.add(new FieldError(f + ".projectCode", "โครงการ " + p.projectCode() + " อยู่นอกขอบเขตของ CAR นี้"));
            }
            if (p.description() != null && p.description().length() > MAX_TEXT) {
                e.add(new FieldError(f + ".description", "รายละเอียดต้องไม่เกิน " + MAX_TEXT + " ตัวอักษร"));
            }
            if (p.frequency() < 0 || p.frequency() > 1_000_000) {
                e.add(new FieldError(f + ".frequency", "ความถี่ต้องอยู่ระหว่าง 0–1,000,000"));
            }
            weight(e, f + ".weight", p.weight());
        }
        // Step 4: ความถี่รวมต้องมากกว่า 0 เพื่อคำนวณได้
        if (problems.stream().mapToLong(FlowProblem::frequency).sum() == 0) {
            e.add(new FieldError("problems", "ความถี่รวมต้องมากกว่า 0"));
        }
        return e;
    }

    private record ProblemDuplicateKey(String name, String category, String description, String projectCode,
                                       int frequency, BigDecimal weight, BigDecimal metricValue) {
        static ProblemDuplicateKey of(FlowProblem problem) {
            return new ProblemDuplicateKey(problem.name(), problem.category(), problem.description(),
                    problem.projectCode(), problem.frequency(),
                    problem.weight() == null ? null : problem.weight().stripTrailingZeros(),
                    problem.metricValue() == null ? null : problem.metricValue().stripTrailingZeros());
        }
    }

    /**
     * ขั้นที่ 3: กลุ่มต้องครอบคลุมทุกปัญหา ปัญหาละ 1 กลุ่ม และตั้งชื่อหมวดไม่ซ้ำ.
     *
     * @param groups   กลุ่ม
     * @param problems ปัญหา
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> groups(List<ProblemGroup> groups, List<FlowProblem> problems) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: ต้องมีกลุ่ม
        if (groups == null || groups.isEmpty()) {
            e.add(new FieldError("groups", "ต้องจัดกลุ่มอย่างน้อย 1 กลุ่ม"));
            return e;
        }
        Set<String> problemIds = new HashSet<>();
        problems.forEach(p -> problemIds.add(p.id()));
        Map<String, String> assigned = new HashMap<>();
        Set<String> names = new HashSet<>();
        Set<String> groupIds = new HashSet<>();
        // Step 2: ตรวจทีละกลุ่ม
        for (int i = 0; i < groups.size(); i++) {
            ProblemGroup g = groups.get(i);
            String f = "groups[" + i + "]";
            if (g.id() == null || g.id().isBlank() || !groupIds.add(g.id())) {
                e.add(new FieldError(f + ".id", "รหัสกลุ่มว่างหรือซ้ำ"));
            }
            required(e, f + ".name", g.name(), "ชื่อหมวด", MAX_NAME);
            if (g.name() != null && !g.name().isBlank() && !names.add(g.name().trim().toLowerCase())) {
                e.add(new FieldError(f + ".name", "ชื่อหมวด \"" + g.name().trim() + "\" ซ้ำกับกลุ่มอื่น"));
            }
            if (g.problemIds().isEmpty()) {
                e.add(new FieldError(f + ".problemIds", "กลุ่ม \"" + g.name() + "\" ยังไม่มีปัญหา"));
            }
            for (String pid : g.problemIds()) {
                if (!problemIds.contains(pid)) {
                    e.add(new FieldError(f + ".problemIds", "ไม่พบปัญหา " + pid));
                } else if (assigned.putIfAbsent(pid, g.id()) != null) {
                    e.add(new FieldError(f + ".problemIds", "ปัญหา " + pid + " อยู่ในหลายกลุ่ม"));
                }
            }
        }
        // อนุญาตให้มีปัญหาที่ยังไม่ได้จัดกลุ่มเหลืออยู่ได้ (ผู้ใช้เลือกไม่นำบางปัญหาเข้ากลุ่มเพื่อวิเคราะห์ต่อได้)
        return e;
    }

    /**
     * ขั้นที่ 4: น้ำหนักทุกหมวด เทคนิค และ alpha.
     *
     * @param weights   น้ำหนักต่อกลุ่ม
     * @param groups    กลุ่ม
     * @param technique เทคนิค
     * @param alpha     ระดับนัยสำคัญ
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> calculation(Map<String, Double> weights, List<ProblemGroup> groups, Technique technique,
                                               double alpha) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: เทคนิคและ alpha
        if (technique == null) {
            e.add(new FieldError("technique", "กรุณาเลือกเทคนิค"));
        }
        if (ChiSquareTest.ALLOWED_ALPHAS.stream().noneMatch(a -> Math.abs(a - alpha) < 1e-9)) {
            e.add(new FieldError("alpha", "alpha ต้องเป็น 0.01, 0.05 หรือ 0.10"));
        }
        // Step 2: ทุกหมวดต้องมีน้ำหนัก 1–10
        for (ProblemGroup g : groups) {
            Double w = weights == null ? null : weights.get(g.id());
            if (w == null) {
                e.add(new FieldError("weights." + g.id(), "กรุณากรอกน้ำหนักของหมวด \"" + g.name() + "\""));
            } else {
                weight(e, "weights." + g.id(), w);
            }
        }
        if (weights != null) {
            weights.keySet().stream().filter(k -> groups.stream().noneMatch(g -> g.id().equals(k)))
                    .forEach(k -> e.add(new FieldError("weights." + k, "ไม่พบหมวด " + k)));
        }
        return e;
    }

    /**
     * ขั้นที่ 5: ต้องเลือกหมวด และต้องมีเหตุผลถ้าไม่เลือกตามผล.
     *
     * @param groupId            หมวดที่เลือก
     * @param reason             เหตุผล
     * @param recommendedGroupId หมวดที่ระบบแนะนำ
     * @param groups             กลุ่มทั้งหมด
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> selection(String groupId, String reason, String recommendedGroupId,
                                             List<ProblemGroup> groups) {
        return selection(groupId == null ? null : List.of(groupId), reason, recommendedGroupId, groups);
    }

    /** ขั้นที่ 5: ต้องเลือกกลุ่มอย่างน้อยหนึ่งกลุ่ม; ลำดับที่ส่งเข้ามาถูกเก็บเป็นลำดับการทำงาน. */
    public static List<FieldError> selection(List<String> groupIds, String reason, String recommendedGroupId,
                                             List<ProblemGroup> groups) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: ต้องเลือกอย่างน้อยหนึ่งกลุ่ม และแต่ละกลุ่มต้องมีอยู่จริงไม่ซ้ำ
        if (groupIds == null || groupIds.isEmpty()) {
            e.add(new FieldError("groupIds", "กรุณาเลือกหมวดปัญหาที่จะแก้ไขอย่างน้อยหนึ่งหมวด"));
            return e;
        }
        Set<String> known = groups.stream().map(ProblemGroup::id).collect(java.util.stream.Collectors.toSet());
        if (groupIds.stream().anyMatch(id -> id == null || !known.contains(id))
                || groupIds.stream().distinct().count() != groupIds.size()) {
            e.add(new FieldError("groupIds", "มีหมวดที่ไม่ถูกต้องหรือเลือกซ้ำ"));
        }
        // Step 2: หลายหมวดหรือเลือกต่างจากผลวิเคราะห์ → ต้องระบุเหตุผล
        boolean follows = groupIds.size() == 1 && java.util.Objects.equals(groupIds.getFirst(), recommendedGroupId);
        if (!follows && (reason == null || reason.isBlank())) {
            e.add(new FieldError("reason", groupIds.size() > 1
                    ? "เลือกหลายหมวด ต้องระบุเหตุผล" : "เลือกต่างจากผลวิเคราะห์ ต้องระบุเหตุผล"));
        }
        if (reason != null && reason.length() > MAX_TEXT) {
            e.add(new FieldError("reason", "เหตุผลต้องไม่เกิน " + MAX_TEXT + " ตัวอักษร"));
        }
        return e;
    }

    /**
     * ขั้นที่ 7: ต้องมีทั้งสาเหตุที่ทำให้เกิดและสาเหตุที่หลุดรอดอย่างน้อยอย่างละ 1.
     *
     * @param causes สาเหตุที่ยืนยัน
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> causes(List<ConfirmedCause> causes) {
        List<FieldError> e = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        // Step 1: ตรวจทีละรายการ
        for (int i = 0; i < causes.size(); i++) {
            ConfirmedCause c = causes.get(i);
            String f = "causes[" + i + "]";
            if (c.id() == null || c.id().isBlank() || !ids.add(c.id())) {
                e.add(new FieldError(f + ".id", "รหัสสาเหตุว่างหรือซ้ำ"));
            }
            required(e, f + ".text", c.text(), "ข้อความสาเหตุ", MAX_TEXT);
            if (c.kind() == null) {
                e.add(new FieldError(f + ".kind", "กรุณาระบุประเภทสาเหตุ"));
            }
        }
        // Step 2: ต้องมีอย่างละ 1
        if (causes.stream().noneMatch(c -> c.kind() == CauseKind.OCCURRENCE)) {
            e.add(new FieldError("occurrence", "ต้องยืนยันสาเหตุที่ทำให้เกิด (Occurrence) อย่างน้อย 1 รายการ"));
        }
        if (causes.stream().noneMatch(c -> c.kind() == CauseKind.ESCAPE)) {
            e.add(new FieldError("escape", "ต้องยืนยันสาเหตุที่หลุดรอด (Escape/Detection) อย่างน้อย 1 รายการ"));
        }
        return e;
    }

    /**
     * ขั้นที่ 8: มาตรการ ≥ 1 แต่ละรายการมีผู้รับผิดชอบ กำหนดเสร็จ รายละเอียด และสาเหตุที่แก้.
     *
     * @param actions     มาตรการ
     * @param causes      สาเหตุที่ยืนยัน
     * @param activeUsers รหัสผู้ใช้ที่ใช้งานอยู่
     * @param today       วันนี้ (กำหนดเสร็จต้องไม่ย้อนหลัง)
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> actions(List<FlowAction> actions, List<ConfirmedCause> causes, Set<String> activeUsers,
                                           LocalDate today) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: ต้องมีอย่างน้อย 1 มาตรการ
        if (actions.isEmpty()) {
            e.add(new FieldError("actions", "ต้องมีมาตรการอย่างน้อย 1 รายการ"));
            return e;
        }
        Set<String> causeIds = new HashSet<>();
        causes.forEach(c -> causeIds.add(c.id()));
        Set<String> ids = new HashSet<>();
        // Step 2: ตรวจทีละมาตรการ
        for (int i = 0; i < actions.size(); i++) {
            FlowAction a = actions.get(i);
            String f = "actions[" + i + "]";
            if (a.id() == null || a.id().isBlank() || !ids.add(a.id())) {
                e.add(new FieldError(f + ".id", "รหัสมาตรการว่างหรือซ้ำ"));
            }
            required(e, f + ".title", a.title(), "ชื่อมาตรการ", MAX_NAME);
            required(e, f + ".details", a.details(), "รายละเอียด", MAX_TEXT);
            if (a.ownerId() == null || a.ownerId().isBlank()
                    || (!activeUsers.isEmpty() && !activeUsers.contains(a.ownerId()))) {
                e.add(new FieldError(f + ".ownerId", "กรุณาระบุผู้รับผิดชอบ"));
            }
            if (a.dueDate() == null) {
                e.add(new FieldError(f + ".dueDate", "กรุณาระบุกำหนดเสร็จ"));
            } else if (a.dueDate().isBefore(today)) {
                e.add(new FieldError(f + ".dueDate", "กำหนดเสร็จต้องไม่ย้อนหลัง"));
            }
            if (a.causeIds().isEmpty()) {
                e.add(new FieldError(f + ".causeIds", "กรุณาเลือกสาเหตุที่มาตรการนี้แก้อย่างน้อย 1 รายการ"));
            }
            a.causeIds().stream().filter(c -> !causeIds.contains(c))
                    .forEach(c -> e.add(new FieldError(f + ".causeIds", "ไม่พบสาเหตุ " + c)));
        }
        return e;
    }

    /**
     * ขั้นที่ 9: ตัวชี้วัด ≥ 1 วันที่ตรวจ และสรุปผล.
     *
     * @param result ผลตรวจ
     * @param today  วันนี้ (วันที่ตรวจต้องไม่อยู่ในอนาคต)
     * @return ข้อผิดพลาด
     */
    public static List<FieldError> effectiveness(EffectivenessResult result, LocalDate today) {
        List<FieldError> e = new ArrayList<>();
        // Step 1: ต้องมีผลตรวจ
        if (result == null || result.measures().isEmpty()) {
            e.add(new FieldError("measures", "ต้องบันทึกตัวชี้วัดอย่างน้อย 1 รายการ"));
            return e;
        }
        // Step 2: ตรวจแต่ละตัวชี้วัด
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < result.measures().size(); i++) {
            EffectivenessMeasure m = result.measures().get(i);
            String f = "measures[" + i + "]";
            if (m.id() == null || m.id().isBlank() || !ids.add(m.id())) {
                e.add(new FieldError(f + ".id", "รหัสตัวชี้วัดว่างหรือซ้ำ"));
            }
            required(e, f + ".metric", m.metric(), "ชื่อตัวชี้วัด", MAX_NAME);
            if (!Double.isFinite(m.before()) || !Double.isFinite(m.after()) || m.before() < 0 || m.after() < 0) {
                e.add(new FieldError(f + ".after", "ค่าก่อน/หลังต้องเป็นตัวเลขที่ไม่ติดลบ"));
            }
        }
        // Step 3: วันที่และสรุปผล
        if (result.checkedOn() == null) {
            e.add(new FieldError("checkedOn", "กรุณาระบุวันที่ตรวจ"));
        } else if (result.checkedOn().isAfter(today)) {
            e.add(new FieldError("checkedOn", "วันที่ตรวจต้องไม่อยู่ในอนาคต"));
        }
        required(e, "conclusion", result.conclusion(), "สรุปผล", MAX_TEXT);
        return e;
    }

    private static void required(List<FieldError> e, String field, String value, String label, int max) {
        if (value == null || value.isBlank()) {
            e.add(new FieldError(field, "กรุณากรอก" + label));
        } else if (value.length() > max) {
            e.add(new FieldError(field, label + "ต้องไม่เกิน " + max + " ตัวอักษร"));
        }
    }

    private static void weight(List<FieldError> e, String field, BigDecimal w) {
        if (w == null || w.compareTo(BigDecimal.valueOf(MIN_WEIGHT)) < 0
                || w.compareTo(BigDecimal.valueOf(MAX_WEIGHT)) > 0) {
            e.add(new FieldError(field, "น้ำหนักต้องอยู่ระหว่าง 1–10"));
            return;
        }
        try {
            if (w.setScale(18, RoundingMode.UNNECESSARY).precision() > 38) {
                e.add(new FieldError(field, "น้ำหนักต้องมีทศนิยมไม่เกิน 18 ตำแหน่ง"));
            }
        } catch (ArithmeticException ex) {
            e.add(new FieldError(field, "น้ำหนักต้องมีทศนิยมไม่เกิน 18 ตำแหน่ง"));
        }
    }

    private static void weight(List<FieldError> e, String field, double w) {
        if (!Double.isFinite(w)) {
            e.add(new FieldError(field, "น้ำหนักต้องอยู่ระหว่าง 1–10"));
            return;
        }
        weight(e, field, BigDecimal.valueOf(w));
    }
}
