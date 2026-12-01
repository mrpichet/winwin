package com.example.car.domain.calc;

import java.math.BigDecimal;
import java.util.List;

/**
 * ผลคำนวณ Pareto.
 *
 * @param rows    แถวที่เรียงแล้ว
 * @param total   ผลรวม Freq. × Wt. ทั้งหมด
 * @param message ข้อความแจ้ง (เช่น ผลรวมเป็น 0 จึงไม่คำนวณสัดส่วน) หรือ null
 */
public record ParetoResult(List<ParetoRow> rows, BigDecimal total, String message) {

    /**
     * สร้างผลลัพธ์พร้อมทำสำเนารายการ.
     *
     * @param rows    แถว
     * @param total   ผลรวม
     * @param message ข้อความแจ้ง
     */
    public ParetoResult {
        rows = rows == null ? List.of() : List.copyOf(rows);
    }
}
