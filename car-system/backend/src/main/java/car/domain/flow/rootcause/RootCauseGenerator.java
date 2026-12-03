package car.domain.flow.rootcause;

/**
 * ตัวสร้างผลวิเคราะห์สาเหตุรากอัตโนมัติ (ขั้นที่ 6) — implementation: RuleBased (ค่าเริ่มต้น) และ Llm (ทางเลือก).
 */
public interface RootCauseGenerator {

    /**
     * สร้างผลวิเคราะห์.
     *
     * @param request ข้อมูลนำเข้า
     * @return ผลวิเคราะห์ที่ผ่าน {@link RootCauseSchema#validate} แล้ว
     * @throws RootCauseGenerationException เมื่อสร้างไม่สำเร็จ (ผู้เรียกควร fallback)
     */
    RootCauseAnalysis generate(RootCauseRequest request);

    /**
     * ที่มาที่ใส่ในรายการที่สร้าง.
     *
     * @return SYSTEM_RULE หรือ SYSTEM_LLM
     */
    ItemSource source();
}
