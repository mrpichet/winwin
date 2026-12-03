package car.domain.flow;

import java.util.ArrayList;
import java.util.List;

/**
 * Chi-square goodness-of-fit แบบ Java ล้วน (ไม่พึ่งไลบรารี) สำหรับขั้นที่ 4 เทคนิค Hypothesis.
 *
 * <p>H0: ความถี่ของทุกหมวดเท่ากัน (expected = total / k). ใช้ <b>ความถี่เท่านั้น</b> —
 * น้ำหนักมีผลแค่การจัดลำดับ Score. p-value คำนวณจาก upper regularized incomplete gamma
 * Q(df/2, χ²/2) ด้วย series / continued fraction (Numerical Recipes §6.2).</p>
 */
public final class ChiSquareTest {

    /** ค่า alpha ที่อนุญาต */
    public static final List<Double> ALLOWED_ALPHAS = List.of(0.01, 0.05, 0.10);
    /** ค่า alpha เริ่มต้น */
    public static final double DEFAULT_ALPHA = 0.05;
    /** เกณฑ์ expected ขั้นต่ำก่อนเตือน */
    public static final double MIN_EXPECTED = 5.0;

    private static final int MAX_ITERATIONS = 500;
    private static final double EPS = 1e-15;
    private static final double FPMIN = 1e-300;

    private ChiSquareTest() {
    }

    /**
     * ทดสอบ chi-square goodness-of-fit.
     *
     * @param scores หมวดเรียงตาม Score (ใช้ frequency เป็น observed)
     * @param alpha  ระดับนัยสำคัญ (0.01, 0.05 หรือ 0.10)
     * @return ผลการทดสอบ
     * @throws IllegalArgumentException ถ้า alpha ไม่อยู่ในค่าที่อนุญาต
     */
    public static ChiSquareResult test(List<CategoryScore> scores, double alpha) {
        // Step 1: ตรวจ alpha
        if (ALLOWED_ALPHAS.stream().noneMatch(a -> Math.abs(a - alpha) < 1e-9)) {
            throw new IllegalArgumentException("alpha ต้องเป็น 0.01, 0.05 หรือ 0.10");
        }
        int k = scores.size();
        long total = scores.stream().mapToLong(CategoryScore::frequency).sum();
        double zCrit = criticalZ(alpha);
        List<String> warnings = new ArrayList<>();
        // Step 2: กรณีทดสอบไม่ได้
        if (k < 2 || total == 0) {
            warnings.add(k < 2 ? "มีหมวดน้อยกว่า 2 หมวด จึงทดสอบ chi-square ไม่ได้ — กรุณากลับไปจัดกลุ่มให้มีอย่างน้อย 2 หมวด"
                    : "ความถี่รวมเป็น 0 จึงทดสอบ chi-square ไม่ได้");
            List<ChiSquareRow> rows = scores.stream()
                    .map(s -> new ChiSquareRow(s.groupId(), s.name(), s.frequency(), 0, 0, false)).toList();
            return new ChiSquareResult(alpha, rows, null, Math.max(k - 1, 0), null, zCrit, false, false,
                    "ทดสอบไม่ได้", warnings);
        }
        // Step 3: expected, residual และ χ²
        double expected = (double) total / k;
        double chi2 = 0;
        List<ChiSquareRow> rows = new ArrayList<>();
        for (CategoryScore s : scores) {
            double diff = s.frequency() - expected;
            chi2 += diff * diff / expected;
            double residual = diff / Math.sqrt(expected);
            rows.add(new ChiSquareRow(s.groupId(), s.name(), s.frequency(), expected, residual, Math.abs(residual) > zCrit));
        }
        if (expected < MIN_EXPECTED) {
            warnings.add(String.format("ค่าคาดหวังต่อหมวด = %.2f น้อยกว่า 5 ผลการทดสอบอาจไม่น่าเชื่อถือ"
                    + " — ควรรวมหมวดหรือขยายขอบเขตข้อมูล", expected));
        }
        // Step 4: p-value และสรุปผล
        int df = k - 1;
        double p = upperTail(chi2, df);
        boolean reject = p < alpha;
        String conclusion = reject
                ? String.format("ปฏิเสธ H0 (p = %.4f < α = %.2f): ความถี่ของแต่ละหมวดไม่สม่ำเสมออย่างมีนัยสำคัญ", p, alpha)
                : String.format("ไม่ปฏิเสธ H0 (p = %.4f ≥ α = %.2f): ยังไม่มีหลักฐานว่าความถี่แต่ละหมวดต่างกัน", p, alpha);
        return new ChiSquareResult(alpha, rows, chi2, df, p, zCrit, reject, true, conclusion, warnings);
    }

    /**
     * ค่าวิกฤต z สองหางของ alpha ที่อนุญาต.
     *
     * @param alpha ระดับนัยสำคัญ
     * @return 2.576 / 1.960 / 1.645
     */
    public static double criticalZ(double alpha) {
        // Step 1: ค่ามาตรฐานจากตาราง normal
        if (Math.abs(alpha - 0.01) < 1e-9) {
            return 2.576;
        }
        return Math.abs(alpha - 0.10) < 1e-9 ? 1.645 : 1.960;
    }

    /**
     * P(X ≥ x) ของการแจกแจง chi-square ที่ df องศาอิสระ.
     *
     * @param x  ค่าสถิติ (≥ 0)
     * @param df องศาอิสระ (≥ 1)
     * @return p-value
     */
    public static double upperTail(double x, int df) {
        // Step 1: Q(a, x/2) โดย a = df/2
        if (x <= 0) {
            return 1.0;
        }
        return regularizedGammaQ(df / 2.0, x / 2.0);
    }

    /**
     * upper regularized incomplete gamma Q(a, x) = 1 − P(a, x).
     *
     * @param a พารามิเตอร์รูปร่าง (&gt; 0)
     * @param x ตำแหน่ง (≥ 0)
     * @return Q(a, x)
     */
    static double regularizedGammaQ(double a, double x) {
        // Step 1: เลือกวิธีที่ลู่เข้าเร็ว: series เมื่อ x < a + 1, continued fraction เมื่อมากกว่า
        if (x < a + 1) {
            return 1.0 - gammaSeries(a, x);
        }
        return gammaContinuedFraction(a, x);
    }

    private static double gammaSeries(double a, double x) {
        // Step 1: P(a,x) = e^{-x} x^a / Γ(a+1) · Σ x^n / ((a+1)...(a+n))
        double ap = a;
        double sum = 1.0 / a;
        double del = sum;
        for (int n = 0; n < MAX_ITERATIONS; n++) {
            ap += 1;
            del *= x / ap;
            sum += del;
            if (Math.abs(del) < Math.abs(sum) * EPS) {
                break;
            }
        }
        return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    }

    private static double gammaContinuedFraction(double a, double x) {
        // Step 1: Lentz's method สำหรับ Q(a,x)
        double b = x + 1 - a;
        double c = 1 / FPMIN;
        double d = 1 / b;
        double h = d;
        for (int i = 1; i < MAX_ITERATIONS; i++) {
            double an = -i * (i - a);
            b += 2;
            d = an * d + b;
            if (Math.abs(d) < FPMIN) {
                d = FPMIN;
            }
            c = b + an / c;
            if (Math.abs(c) < FPMIN) {
                c = FPMIN;
            }
            d = 1 / d;
            double del = d * c;
            h *= del;
            if (Math.abs(del - 1) < EPS) {
                break;
            }
        }
        return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
    }

    /**
     * ln Γ(x) ด้วย Lanczos approximation (g = 7, n = 9) ความแม่นยำ ~1e-15.
     *
     * @param x ค่าบวก
     * @return ln Γ(x)
     */
    static double logGamma(double x) {
        // Step 1: สัมประสิทธิ์ Lanczos
        double[] c = {0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
                -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
                1.5056327351493116e-7};
        // Step 2: ใช้ reflection เมื่อ x < 0.5
        if (x < 0.5) {
            return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x);
        }
        double xx = x - 1;
        double sum = c[0];
        for (int i = 1; i < c.length; i++) {
            sum += c[i] / (xx + i);
        }
        double t = xx + 7.5;
        return 0.5 * Math.log(2 * Math.PI) + (xx + 0.5) * Math.log(t) - t + Math.log(sum);
    }
}
