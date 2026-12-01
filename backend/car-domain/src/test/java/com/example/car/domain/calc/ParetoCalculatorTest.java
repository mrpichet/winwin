package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.ParetoInput;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * ทดสอบการคำนวณ Pareto (ค่าสะสม, ร้อยละสะสมปัดเศษ 2 ตำแหน่ง, น้ำหนัก, ผลรวมเป็นศูนย์).
 */
class ParetoCalculatorTest {

    /**
     * ข้อมูลทดสอบตามข้อกำหนด: 54/3/1 → Cum. 54/57/58 และ Cum.% 93.10/98.28/100.00.
     */
    @Test
    @DisplayName("54/3/1 ให้ Cum. 54/57/58 และ Cum.% 93.10/98.28/100.00")
    void specificationExample() {
        // Step 1: เตรียมข้อมูลตามลำดับที่ไม่เรียง เพื่อตรวจการเรียงด้วย
        List<ParetoInput> in = List.of(
                new ParetoInput("b", 2, "B", 3, 1),
                new ParetoInput("a", 1, "A", 54, 1),
                new ParetoInput("c", 3, "C", 1, 1));
        // Step 2: คำนวณ
        ParetoResult r = ParetoCalculator.compute(in);
        // Step 3: ตรวจลำดับ ค่าสะสม และร้อยละสะสม
        assertEquals(List.of("a", "b", "c"), r.rows().stream().map(ParetoRow::id).toList());
        assertEquals(List.of(new BigDecimal("54"), new BigDecimal("57"), new BigDecimal("58")),
                r.rows().stream().map(x -> x.cumulative().stripTrailingZeros()).toList());
        assertEquals(List.of("93.10", "98.28", "100.00"),
                r.rows().stream().map(x -> x.cumulativePercent().toPlainString()).toList());
        assertEquals(0, new BigDecimal("58").compareTo(r.total()));
        assertNull(r.message());
    }

    /**
     * ผลรวมเป็นศูนย์ต้องไม่หารด้วยศูนย์ และแจ้งข้อความ.
     */
    @Test
    @DisplayName("ผลรวมเป็นศูนย์: Cum.% เป็น null และมีข้อความแจ้ง")
    void zeroTotal() {
        // Step 1: ทุกรายการความถี่ 0
        ParetoResult r = ParetoCalculator.compute(List.of(
                new ParetoInput("a", 1, "A", 0, 1), new ParetoInput("b", 2, "B", 0, 1)));
        // Step 2: ตรวจผล
        assertEquals(2, r.rows().size());
        r.rows().forEach(row -> assertNull(row.cumulativePercent()));
        assertEquals(ParetoCalculator.ZERO_TOTAL_MESSAGE, r.message());
    }

    /**
     * น้ำหนักไม่เท่ากันต้องเปลี่ยนลำดับ (score = frequency × weight).
     */
    @Test
    @DisplayName("น้ำหนักต่างกันทำให้ลำดับเปลี่ยน")
    void weightsChangeOrder() {
        // Step 1: A ความถี่มากกว่าแต่น้ำหนักต่ำ
        ParetoResult r = ParetoCalculator.compute(List.of(
                new ParetoInput("a", 1, "A", 10, 1),
                new ParetoInput("b", 2, "B", 4, 3)));
        // Step 2: B (score 12) ต้องมาก่อน A (score 10)
        assertEquals("b", r.rows().get(0).id());
        assertEquals(0, new BigDecimal("12").compareTo(r.rows().get(0).score()));
        assertEquals("54.55", r.rows().get(0).cumulativePercent().toPlainString());
        assertEquals("100.00", r.rows().get(1).cumulativePercent().toPlainString());
    }

    /**
     * คะแนนเท่ากันเรียงตามความถี่ แล้วตามลำดับเดิม (no).
     */
    @Test
    @DisplayName("คะแนนเท่ากัน: เรียงตามความถี่แล้วตามลำดับ")
    void tieBreak() {
        // Step 1: score เท่ากัน 6
        ParetoResult r = ParetoCalculator.compute(List.of(
                new ParetoInput("x", 2, "X", 3, 2),
                new ParetoInput("y", 1, "Y", 6, 1),
                new ParetoInput("z", 3, "Z", 6, 1)));
        // Step 2: Y,Z (ความถี่ 6, no 1 ก่อน 3) แล้ว X
        assertEquals(List.of("y", "z", "x"), r.rows().stream().map(ParetoRow::id).toList());
        assertNotNull(r.rows().get(2).cumulativePercent());
    }
}
