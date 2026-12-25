package car.domain.flow;

import car.domain.flow.rootcause.RootCauseState;
import car.domain.model.CarLevel;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * CAR Flow — aggregate ของ CAR แบบ 9 ขั้นตอน ใช้ร่วมกันทั้ง Organization CAR และ Project CAR
 * (ต่างกันเฉพาะขอบเขตในขั้นที่ 1). Immutable: ทุกการเปลี่ยนแปลงสร้างสำเนาใหม่.
 *
 * @param id               รหัส
 * @param code             รหัสที่แสดง (เช่น FLOW-2026-0001)
 * @param title            ชื่อ CAR
 * @param scope            ขอบเขต (ขั้นที่ 1)
 * @param technique        เทคนิค (ขั้นที่ 1, เปลี่ยนได้ในขั้นที่ 4)
 * @param alpha            ระดับนัยสำคัญของ Hypothesis
 * @param problems         ตารางปัญหา (ขั้นที่ 2)
 * @param columnOrder      ลำดับคอลัมน์ของตารางปัญหาที่ผู้ใช้จัด
 * @param groups           กลุ่ม/หมวด (ขั้นที่ 3)
 * @param weights          น้ำหนักต่อหมวด (ขั้นที่ 4)
 * @param selection        หมวดที่เลือก (ขั้นที่ 5)
 * @param rootCause        ผลวิเคราะห์สาเหตุราก (ขั้นที่ 6)
 * @param causes           สาเหตุที่ยืนยัน (ขั้นที่ 7)
 * @param actions          มาตรการ (ขั้นที่ 8)
 * @param actionsConfirmed ยืนยันชุดมาตรการแล้ว
 * @param effectiveness    ผลตรวจประสิทธิผล (ขั้นที่ 9)
 * @param completedStep    ขั้นสุดท้ายที่บันทึกผ่านแล้ว (0–9)
 * @param version          optimistic version
 * @param createdBy        ผู้สร้าง
 * @param createdAt        เวลาสร้าง
 * @param updatedAt        เวลาแก้ไขล่าสุด
 */
public record CarFlow(String id, String code, String title, FlowScope scope, Technique technique, double alpha,
                      List<FlowProblem> problems, List<String> columnOrder, List<ProblemGroup> groups,
                      Map<String, Double> weights, FlowSelection selection, RootCauseState rootCause,
                      List<ConfirmedCause> causes, List<FlowAction> actions, boolean actionsConfirmed,
                      EffectivenessResult effectiveness, int completedStep, long version, String createdBy,
                      OffsetDateTime createdAt, OffsetDateTime updatedAt) {

    /** ลำดับคอลัมน์เริ่มต้นของตารางปัญหา */
    public static final List<String> DEFAULT_COLUMNS =
            List.of("id", "name", "category", "projectCode", "description", "frequency", "weight");

    /** ลำดับคอลัมน์มาตรฐานรวม metricValue */
    public static final List<String> EXTENDED_COLUMNS =
            List.of("id", "name", "category", "projectCode", "description", "frequency", "weight", "metricValue");

    /**
     * ทำสำเนาแบบ immutable และป้องกัน null.
     */
    public CarFlow {
        problems = problems == null ? List.of() : List.copyOf(problems);
        columnOrder = columnOrder == null || columnOrder.isEmpty() ? DEFAULT_COLUMNS : List.copyOf(columnOrder);
        groups = groups == null ? List.of() : List.copyOf(groups);
        weights = weights == null ? Map.of() : Map.copyOf(weights);
        causes = causes == null ? List.of() : List.copyOf(causes);
        actions = actions == null ? List.of() : List.copyOf(actions);
    }

    /**
     * ระดับ CAR (องค์กร/โครงการ).
     *
     * @return ระดับ
     */
    public CarLevel level() {
        return scope == null ? null : scope.level();
    }

    /**
     * กลุ่มตามรหัส.
     *
     * @param groupId รหัสกลุ่ม
     * @return กลุ่ม หรือ null
     */
    public ProblemGroup group(String groupId) {
        return groups.stream().filter(g -> g.id().equals(groupId)).findFirst().orElse(null);
    }

    /**
     * ตัวช่วยสร้างสำเนาที่แก้ไขบางส่วน (ลดการเรียก constructor ยาว ๆ ซ้ำ).
     *
     * @return builder ที่เริ่มจากค่าปัจจุบัน
     */
    public Builder toBuilder() {
        return new Builder(this);
    }

    /**
     * Builder สำหรับสร้างสำเนาที่แก้ไข.
     */
    public static final class Builder {
        private String id;
        private String code;
        private String title;
        private FlowScope scope;
        private Technique technique;
        private double alpha;
        private List<FlowProblem> problems;
        private List<String> columnOrder;
        private List<ProblemGroup> groups;
        private Map<String, Double> weights;
        private FlowSelection selection;
        private RootCauseState rootCause;
        private List<ConfirmedCause> causes;
        private List<FlowAction> actions;
        private boolean actionsConfirmed;
        private EffectivenessResult effectiveness;
        private int completedStep;
        private long version;
        private String createdBy;
        private OffsetDateTime createdAt;
        private OffsetDateTime updatedAt;

        private Builder(CarFlow f) {
            id = f.id;
            code = f.code;
            title = f.title;
            scope = f.scope;
            technique = f.technique;
            alpha = f.alpha;
            problems = f.problems;
            columnOrder = f.columnOrder;
            groups = f.groups;
            weights = f.weights;
            selection = f.selection;
            rootCause = f.rootCause;
            causes = f.causes;
            actions = f.actions;
            actionsConfirmed = f.actionsConfirmed;
            effectiveness = f.effectiveness;
            completedStep = f.completedStep;
            version = f.version;
            createdBy = f.createdBy;
            createdAt = f.createdAt;
            updatedAt = f.updatedAt;
        }

        /** @param v ชื่อ @return builder */
        public Builder title(String v) { title = v; return this; }
        /** @param v ขอบเขต @return builder */
        public Builder scope(FlowScope v) { scope = v; return this; }
        /** @param v เทคนิค @return builder */
        public Builder technique(Technique v) { technique = v; return this; }
        /** @param v alpha @return builder */
        public Builder alpha(double v) { alpha = v; return this; }
        /** @param v ปัญหา @return builder */
        public Builder problems(List<FlowProblem> v) { problems = v; return this; }
        /** @param v ลำดับคอลัมน์ @return builder */
        public Builder columnOrder(List<String> v) { columnOrder = v; return this; }
        /** @param v กลุ่ม @return builder */
        public Builder groups(List<ProblemGroup> v) { groups = v; return this; }
        /** @param v น้ำหนัก @return builder */
        public Builder weights(Map<String, Double> v) { weights = v; return this; }
        /** @param v การเลือก @return builder */
        public Builder selection(FlowSelection v) { selection = v; return this; }
        /** @param v สาเหตุราก @return builder */
        public Builder rootCause(RootCauseState v) { rootCause = v; return this; }
        /** @param v สาเหตุที่ยืนยัน @return builder */
        public Builder causes(List<ConfirmedCause> v) { causes = v; return this; }
        /** @param v มาตรการ @return builder */
        public Builder actions(List<FlowAction> v) { actions = v; return this; }
        /** @param v ยืนยันมาตรการแล้ว @return builder */
        public Builder actionsConfirmed(boolean v) { actionsConfirmed = v; return this; }
        /** @param v ผลประสิทธิผล @return builder */
        public Builder effectiveness(EffectivenessResult v) { effectiveness = v; return this; }
        /** @param v ขั้นที่ผ่านแล้ว @return builder */
        public Builder completedStep(int v) { completedStep = v; return this; }
        /** @param v version @return builder */
        public Builder version(long v) { version = v; return this; }
        /** @param v เวลาแก้ไข @return builder */
        public Builder updatedAt(OffsetDateTime v) { updatedAt = v; return this; }

        /**
         * สร้าง CarFlow.
         *
         * @return สำเนาใหม่
         */
        public CarFlow build() {
            return new CarFlow(id, code, title, scope, technique, alpha, problems, columnOrder, groups, weights, selection,
                    rootCause, causes, actions, actionsConfirmed, effectiveness, completedStep, version, createdBy,
                    createdAt, updatedAt);
        }
    }
}
