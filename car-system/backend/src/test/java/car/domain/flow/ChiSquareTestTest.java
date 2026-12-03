package car.domain.flow;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบ chi-square goodness-of-fit เทียบค่าจากตารางในตำราสถิติและ Apache Commons Math.
 */
class ChiSquareTestTest {

    private static List<CategoryScore> scores(int... observed) {
        List<CategoryScore> out = new ArrayList<>();
        for (int i = 0; i < observed.length; i++) {
            out.add(new CategoryScore("g" + i, "หมวด " + i, observed[i], 1, observed[i]));
        }
        return out;
    }

    @ParameterizedTest(name = "χ²={0}, df={1} → p={2}")
    @DisplayName("ค่าวิกฤตจากตาราง chi-square ให้ p ตรง alpha")
    @CsvSource({
            "3.841, 1, 0.05",
            "6.635, 1, 0.01",
            "2.706, 1, 0.10",
            "5.991, 2, 0.05",
            "9.210, 2, 0.01",
            "7.815, 3, 0.05",
            "11.070, 5, 0.05",
            "18.307, 10, 0.05",
            "23.209, 10, 0.01"
    })
    void criticalValues(double chi2, int df, double p) {
        assertEquals(p, ChiSquareTest.upperTail(chi2, df), 5e-4);
    }

    @Test
    @DisplayName("ตัวอย่างลูกเต๋า 120 ครั้ง: χ² = 1.6, df = 5, p ≈ 0.9012 → ไม่ปฏิเสธ H0")
    void fairDieExample() {
        // Step 1: observed 22,17,21,20,23,17 (expected 20 ทุกหน้า)
        ChiSquareResult r = ChiSquareTest.test(scores(22, 17, 21, 20, 23, 17), 0.05);
        assertEquals(1.6, r.chiSquare(), 1e-9);
        assertEquals(5, r.degreesOfFreedom());
        assertEquals(0.9012, r.pValue(), 1e-4);
        assertFalse(r.rejectH0());
        assertTrue(r.warnings().isEmpty());
        assertEquals(20.0, r.rows().getFirst().expected(), 1e-9);
    }

    @Test
    @DisplayName("df = 2 มีสูตรปิด p = e^(−χ²/2) และ residual > 1.96 ถูกไฮไลต์")
    void closedFormDf2() {
        ChiSquareResult r = ChiSquareTest.test(scores(50, 30, 20), 0.05);
        assertEquals(14.0, r.chiSquare(), 1e-9);
        assertEquals(Math.exp(-7.0), r.pValue(), 1e-12);
        assertTrue(r.rejectH0());
        // Step 1: residual ของหมวดแรก = (50 − 33.33)/√33.33 ≈ 2.887 > 1.96
        assertEquals(2.8868, r.rows().get(0).residual(), 1e-3);
        assertTrue(r.rows().get(0).significant());
        assertFalse(r.rows().get(1).significant());
        assertTrue(r.rows().get(2).significant());
    }

    @Test
    @DisplayName("ตรงกับ Apache Commons Math ChiSquareTest")
    void matchesCommonsMath() {
        long[] observed = {31, 26, 12, 7, 4, 2};
        double[] expected = new double[observed.length];
        java.util.Arrays.fill(expected, 82.0 / observed.length);
        double commons = new org.apache.commons.math3.stat.inference.ChiSquareTest().chiSquareTest(expected, observed);
        ChiSquareResult r = ChiSquareTest.test(scores(31, 26, 12, 7, 4, 2), 0.05);
        assertEquals(commons, r.pValue(), 1e-10);
    }

    @Test
    @DisplayName("alpha 0.01 / 0.10 ใช้ค่าวิกฤต 2.576 / 1.645")
    void alphaChangesCritical() {
        assertEquals(2.576, ChiSquareTest.test(scores(10, 5), 0.01).criticalResidual());
        assertEquals(1.645, ChiSquareTest.test(scores(10, 5), 0.10).criticalResidual());
        assertThrows(IllegalArgumentException.class, () -> ChiSquareTest.test(scores(10, 5), 0.2));
    }

    @Test
    @DisplayName("เตือนเมื่อ expected < 5 และทดสอบไม่ได้เมื่อมีหมวดน้อยกว่า 2")
    void warnings() {
        ChiSquareResult low = ChiSquareTest.test(scores(5, 2, 1), 0.05);
        assertTrue(low.testable());
        assertTrue(low.warnings().getFirst().contains("น้อยกว่า 5"));
        ChiSquareResult one = ChiSquareTest.test(scores(9), 0.05);
        assertFalse(one.testable());
        assertNull(one.pValue());
        assertTrue(one.warnings().getFirst().contains("น้อยกว่า 2"));
    }
}
