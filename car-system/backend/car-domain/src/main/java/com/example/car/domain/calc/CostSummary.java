package com.example.car.domain.calc;

import com.example.car.domain.model.CostItem;
import com.example.car.domain.model.CostType;

import java.util.List;

/**
 * สรุปต้นทุนและความคุ้มค่าของ CAR (ข้อมูลสนับสนุนการตัดสินใจเท่านั้น).
 * <ul>
 *   <li>COPQ = Σ (ปริมาณ × ต้นทุนต่อหน่วย) ของรายการประเภท PROBLEM</li>
 *   <li>ต้นทุนมาตรการ = Σ (ปริมาณ × ต้นทุนต่อหน่วย) ของรายการประเภท ACTION</li>
 *   <li>ผลประโยชน์สุทธิ = COPQ − ต้นทุนมาตรการ</li>
 *   <li>อัตราส่วนความคุ้มค่า = COPQ ÷ ต้นทุนมาตรการ (ไม่คำนวณเมื่อต้นทุนมาตรการเป็น 0)</li>
 * </ul>
 *
 * @param copq        ต้นทุนปัญหา (Cost of Poor Quality)
 * @param actionCost  ต้นทุนมาตรการ
 * @param netBenefit  ผลประโยชน์สุทธิ
 * @param benefitRatio อัตราส่วน COPQ ÷ ต้นทุนมาตรการ (null ถ้าหารไม่ได้)
 */
public record CostSummary(double copq, double actionCost, double netBenefit, Double benefitRatio) {

    /** สูตรที่แสดงใน UI */
    public static final String FORMULA = "COPQ = Σ(ปริมาณ × ต้นทุนต่อหน่วย) ของต้นทุนปัญหา; "
            + "ต้นทุนมาตรการ = Σ(ปริมาณ × ต้นทุนต่อหน่วย) ของมาตรการ; "
            + "ผลประโยชน์สุทธิ = COPQ − ต้นทุนมาตรการ; อัตราส่วน = COPQ ÷ ต้นทุนมาตรการ";

    /**
     * คำนวณสรุปต้นทุน.
     *
     * @param items รายการต้นทุน
     * @return สรุปต้นทุน
     */
    public static CostSummary of(List<CostItem> items) {
        // Step 1: รวมแยกตามประเภท
        double copq = items.stream().filter(i -> i.type() == CostType.PROBLEM).mapToDouble(CostItem::amount).sum();
        double action = items.stream().filter(i -> i.type() == CostType.ACTION).mapToDouble(CostItem::amount).sum();
        // Step 2: คำนวณผลประโยชน์และอัตราส่วน (ปัด 2 ตำแหน่ง)
        Double ratio = action == 0 ? null : Math.round(copq / action * 100.0) / 100.0;
        return new CostSummary(copq, action, copq - action, ratio);
    }
}
