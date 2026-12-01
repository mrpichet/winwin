package com.example.car.domain.model.analysis;

import java.util.List;

/**
 * ข้อมูลนำเข้า Pareto (เช่น Pareto ของ defect ในขั้นจัดกลุ่มข้อบกพร่อง).
 *
 * @param items รายการหมวดหมู่และความถี่/น้ำหนัก
 */
public record ParetoData(List<ParetoInput> items) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param items รายการ
     */
    public ParetoData {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
