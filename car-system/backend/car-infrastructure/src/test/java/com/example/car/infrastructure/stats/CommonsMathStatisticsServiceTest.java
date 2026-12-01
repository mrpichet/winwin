package com.example.car.infrastructure.stats;

import com.example.car.domain.calc.StatisticsService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบบริการสถิติเทียบกับค่าที่คำนวณด้วยมือ.
 */
class CommonsMathStatisticsServiceTest {

    private static final double EPS = 1e-4;
    private final StatisticsService stats = new CommonsMathStatisticsService();

    /**
     * ค่าเฉลี่ย SD และช่วงความเชื่อมั่น 95%.
     * <p>[2,4,4,4,5,5,7,9]: mean = 5, s = √(32/7) = 2.13809, t(0.975, 7) = 2.364624,
     * ครึ่งช่วง = 2.364624 × 2.13809 / √8 = 1.78750 → CI 3.21250..6.78750</p>
     */
    @Test
    @DisplayName("Descriptive: mean/SD/CI ตรงกับการคำนวณมือ")
    void descriptive() {
        // Step 1: คำนวณ
        StatisticsService.Descriptive d = stats.describe(List.of(2.0, 4.0, 4.0, 4.0, 5.0, 5.0, 7.0, 9.0), 0.95);
        // Step 2: เทียบ
        assertEquals(8, d.n());
        assertEquals(5.0, d.mean(), EPS);
        assertEquals(2.13809, d.sd(), EPS);
        assertEquals(3.21250, d.ciLow(), 1e-3);
        assertEquals(6.78750, d.ciHigh(), 1e-3);
        assertEquals(2.0, d.min(), EPS);
        assertEquals(9.0, d.max(), EPS);
    }

    /**
     * Welch t-test.
     * <p>before [1..5] mean 3 var 2.5; after [2,4,6,8,10] mean 6 var 10.
     * se = √(2.5/5 + 10/5) = 1.58114, t = 3/1.58114 = 1.89737,
     * df = 2.5² / (0.5²/4 + 2²/4) = 5.88235</p>
     */
    @Test
    @DisplayName("Welch two-sample t-test ตรงกับการคำนวณมือ")
    void welch() {
        // Step 1: คำนวณ
        StatisticsService.TTestResult r = stats.compare(List.of(1.0, 2.0, 3.0, 4.0, 5.0),
                List.of(2.0, 4.0, 6.0, 8.0, 10.0), false, 0.95);
        // Step 2: เทียบ (ผลต่าง = after − before)
        assertEquals(3.0, r.meanDifference(), EPS);
        assertEquals(1.89737, r.tStatistic(), EPS);
        assertEquals(5.88235, r.degreesOfFreedom(), EPS);
        assertTrue(r.pValue() > 0.10 && r.pValue() < 0.12, "p ≈ 0.108 แต่ได้ " + r.pValue());
        assertTrue(r.ciLow() < 0 && r.ciHigh() > 0, "CI ต้องคร่อม 0 เพราะไม่มีนัยสำคัญ");
    }

    /**
     * Paired t-test.
     * <p>ผลต่าง [1,2,3]: mean 2, sd 1, se = 0.57735, t = 3.46410, df = 2,
     * p (สองทาง, df=2) = 1 − t/√(t²+2) = 0.07418</p>
     */
    @Test
    @DisplayName("Paired t-test ตรงกับการคำนวณมือ")
    void paired() {
        // Step 1: คำนวณ
        StatisticsService.TTestResult r = stats.compare(List.of(10.0, 12.0, 14.0), List.of(11.0, 14.0, 17.0),
                true, 0.95);
        // Step 2: เทียบ
        assertEquals(2.0, r.meanDifference(), EPS);
        assertEquals(3.46410, r.tStatistic(), EPS);
        assertEquals(2.0, r.degreesOfFreedom(), EPS);
        assertEquals(0.07418, r.pValue(), 1e-4);
    }

    /**
     * Pearson correlation และสมการถดถอย.
     * <p>x [1..5], y [2,4,5,4,5]: Sxy = 6, Sxx = 10, Syy = 6 → r = 6/√60 = 0.774597,
     * slope = 0.6, intercept = 2.2, R² = 0.6</p>
     */
    @Test
    @DisplayName("Correlation/regression ตรงกับการคำนวณมือ")
    void correlation() {
        // Step 1: คำนวณ
        StatisticsService.CorrelationResult c = stats.correlate(List.of(1.0, 2.0, 3.0, 4.0, 5.0),
                List.of(2.0, 4.0, 5.0, 4.0, 5.0));
        // Step 2: เทียบ
        assertEquals(5, c.n());
        assertEquals(0.774597, c.r(), EPS);
        assertEquals(0.6, c.slope(), EPS);
        assertEquals(2.2, c.intercept(), EPS);
        assertEquals(0.6, c.rSquare(), EPS);
        assertTrue(c.pValue() > 0.1 && c.pValue() < 0.15, "p ≈ 0.124 แต่ได้ " + c.pValue());
    }
}
