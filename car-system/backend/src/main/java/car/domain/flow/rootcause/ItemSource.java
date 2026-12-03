package car.domain.flow.rootcause;

/**
 * ที่มาของรายการสาเหตุแต่ละรายการ — เก็บแยกจากการแก้ไขของผู้ใช้เพื่อ Reset กลับค่าระบบได้.
 */
public enum ItemSource {
    /** ระบบสร้างด้วยกฎ (RuleBasedRootCauseGenerator) */
    SYSTEM_RULE,
    /** ระบบสร้างด้วย LLM (LlmRootCauseGenerator) */
    SYSTEM_LLM,
    /** รายการของระบบที่ผู้ใช้แก้ไขแล้ว */
    USER_EDITED,
    /** รายการที่ผู้ใช้เพิ่มเอง */
    USER_ADDED;

    /**
     * เป็นค่าที่ระบบสร้างหรือไม่.
     *
     * @return true ถ้าเป็น SYSTEM_*
     */
    public boolean isSystem() {
        return this == SYSTEM_RULE || this == SYSTEM_LLM;
    }
}
