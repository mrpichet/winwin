package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.FmeaItem;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบ FMEA: RPN = S × O × D และการไฮไลต์ severity สูง แม้ RPN ต่ำ.
 */
class FmeaCalculatorTest {

    /**
     * สร้างรายการ FMEA สำหรับทดสอบ.
     *
     * @param id id
     * @param s  severity
     * @param o  occurrence
     * @param d  detection
     * @return FmeaItem
     */
    private static FmeaItem item(String id, int s, int o, int d) {
        // Step 1: ใส่เหตุผลครบทุกค่า
        return new FmeaItem(id, "fm", "effect", "cause", s, "rs", o, "ro", d, "rd");
    }

    /**
     * RPN คำนวณถูกต้อง.
     */
    @Test
    @DisplayName("RPN = S×O×D")
    void rpn() {
        // Step 1: 7×5×4 = 140
        assertEquals(140, FmeaCalculator.rpn(item("a", 7, 5, 4)));
    }

    /**
     * Severity สูง (≥ 9) ต้องถูกไฮไลต์แม้ RPN ต่ำกว่าเกณฑ์.
     */
    @Test
    @DisplayName("Severity 10 แต่ RPN ต่ำ ต้องไฮไลต์")
    void highSeverityLowRpn() {
        // Step 1: S=10, O=2, D=2 → RPN 40 < 100
        List<FmeaRow> rows = FmeaCalculator.compute(List.of(item("a", 10, 2, 2), item("b", 5, 5, 5)), 9, 100);
        FmeaRow a = rows.stream().filter(r -> r.item().id().equals("a")).findFirst().orElseThrow();
        FmeaRow b = rows.stream().filter(r -> r.item().id().equals("b")).findFirst().orElseThrow();
        // Step 2: a: severity สูง RPN ต่ำ; b: RPN 125 สูงกว่าเกณฑ์ แต่ severity ไม่สูง
        assertEquals(40, a.rpn());
        assertTrue(a.highSeverity());
        assertTrue(a.highSeverityLowRpn());
        assertFalse(a.highRpn());
        assertTrue(b.highRpn());
        assertFalse(b.highSeverity());
    }

    /**
     * ไม่มีเหตุผลประกอบคะแนนต้องถูกทำเครื่องหมาย.
     */
    @Test
    @DisplayName("ขาดเหตุผลประกอบคะแนน")
    void missingRationale() {
        // Step 1: ไม่มีเหตุผลของ detection
        FmeaItem noReason = new FmeaItem("a", "fm", "e", "c", 5, "r", 5, "r", 5, " ");
        // Step 2: ตรวจ
        assertTrue(FmeaCalculator.compute(List.of(noReason), 9, 100).getFirst().missingRationale());
    }
}
