package car.domain.flow;

/**
 * วิธีกำหนดขอบเขตข้อมูลของ CAR.
 */
public enum ScopeMode {
    /** เลือกโครงการ (Organization: ≥ 2 โครงการ, Project: 1 โครงการ) */
    PROJECTS,
    /** เลือกช่วงวันที่ (เฉพาะ Organization CAR — ครอบคลุมทุกโครงการในช่วงนั้น) */
    DATE_RANGE
}
