package com.example.car.infrastructure.stats;

import com.example.car.domain.calc.StatisticsService;
import com.example.car.domain.error.DomainValidationException;
import org.apache.commons.math3.distribution.TDistribution;
import org.apache.commons.math3.stat.correlation.PearsonsCorrelation;
import org.apache.commons.math3.stat.descriptive.DescriptiveStatistics;
import org.apache.commons.math3.stat.regression.SimpleRegression;

import java.util.List;

/**
 * Implementation ของ {@link StatisticsService} ที่ห่อ Apache Commons Math (ไลบรารีข้อยกเว้นที่อนุญาต).
 * <ul>
 *   <li>ช่วงความเชื่อมั่นของค่าเฉลี่ย: x̄ ± t(α/2, n−1) · s/√n</li>
 *   <li>Welch t-test: t = (x̄₂ − x̄₁)/√(s₁²/n₁ + s₂²/n₂), df ตาม Welch–Satterthwaite</li>
 *   <li>Paired t-test: d = หลัง − ก่อน, t = d̄/(s_d/√n), df = n − 1</li>
 *   <li>Pearson r พร้อม p-value จาก t = r√((n−2)/(1−r²)) และถดถอยเชิงเส้นอย่างง่าย</li>
 * </ul>
 */
public class CommonsMathStatisticsService implements StatisticsService {

    /**
     * {@inheritDoc}
     *
     * @param values          ข้อมูล
     * @param confidenceLevel ระดับความเชื่อมั่น
     * @return ผลสถิติเชิงพรรณนา
     */
    @Override
    public Descriptive describe(List<Double> values, double confidenceLevel) {
        // Step 1: ต้องมีอย่างน้อย 2 ค่าเพื่อคำนวณ SD
        double[] x = toArray(values, "values");
        if (x.length < 2) {
            throw new DomainValidationException("values", "ต้องมีข้อมูลอย่างน้อย 2 ค่าเพื่อคำนวณส่วนเบี่ยงเบนมาตรฐาน");
        }
        // Step 2: ค่าเฉลี่ย, SD (sample), min/max
        DescriptiveStatistics ds = new DescriptiveStatistics(x);
        double mean = ds.getMean();
        double sd = ds.getStandardDeviation();
        // Step 3: ช่วงความเชื่อมั่นด้วยการแจกแจง t
        double half = tCritical(x.length - 1, confidenceLevel) * sd / Math.sqrt(x.length);
        return new Descriptive(x.length, mean, sd, mean - half, mean + half, confidenceLevel, ds.getMin(), ds.getMax());
    }

    /**
     * {@inheritDoc}
     *
     * @param before          ข้อมูลก่อน
     * @param after           ข้อมูลหลัง
     * @param paired          paired test หรือไม่
     * @param confidenceLevel ระดับความเชื่อมั่น
     * @return ผล t-test
     */
    @Override
    public TTestResult compare(List<Double> before, List<Double> after, boolean paired, double confidenceLevel) {
        // Step 1: สถิติเชิงพรรณนาของแต่ละชุด
        Descriptive b = describe(before, confidenceLevel);
        Descriptive a = describe(after, confidenceLevel);
        double diff;
        double se;
        double df;
        if (paired) {
            // Step 2a: paired — ใช้ผลต่างรายคู่
            if (before.size() != after.size()) {
                throw new DomainValidationException("after", "paired t-test ต้องมีจำนวนข้อมูลก่อนและหลังเท่ากัน");
            }
            double[] d = new double[before.size()];
            for (int i = 0; i < d.length; i++) {
                d[i] = after.get(i) - before.get(i);
            }
            DescriptiveStatistics ds = new DescriptiveStatistics(d);
            diff = ds.getMean();
            se = ds.getStandardDeviation() / Math.sqrt(d.length);
            df = d.length - 1;
        } else {
            // Step 2b: Welch — ไม่สมมติความแปรปรวนเท่ากัน
            double v1 = b.sd() * b.sd() / b.n();
            double v2 = a.sd() * a.sd() / a.n();
            diff = a.mean() - b.mean();
            se = Math.sqrt(v1 + v2);
            df = (v1 + v2) * (v1 + v2) / (v1 * v1 / (b.n() - 1) + v2 * v2 / (a.n() - 1));
        }
        if (se == 0 || Double.isNaN(se)) {
            throw new DomainValidationException("values", "ข้อมูลไม่มีความแปรปรวน จึงทดสอบ t-test ไม่ได้");
        }
        // Step 3: ค่า t, p-value สองทาง และช่วงความเชื่อมั่นของผลต่าง
        double t = diff / se;
        TDistribution dist = new TDistribution(df);
        double p = 2.0 * (1.0 - dist.cumulativeProbability(Math.abs(t)));
        double half = tCritical(df, confidenceLevel) * se;
        return new TTestResult(paired, b, a, diff, diff - half, diff + half, t, df, p, confidenceLevel);
    }

    /**
     * {@inheritDoc}
     *
     * @param x ตัวแปร X
     * @param y ตัวแปร Y
     * @return ผลสหสัมพันธ์
     */
    @Override
    public CorrelationResult correlate(List<Double> x, List<Double> y) {
        // Step 1: ตรวจข้อมูล
        double[] xs = toArray(x, "before");
        double[] ys = toArray(y, "after");
        if (xs.length != ys.length) {
            throw new DomainValidationException("after", "ข้อมูล X และ Y ต้องมีจำนวนเท่ากัน");
        }
        if (xs.length < 3) {
            throw new DomainValidationException("before", "ต้องมีข้อมูลอย่างน้อย 3 คู่");
        }
        // Step 2: Pearson r และ p-value
        double r = new PearsonsCorrelation().correlation(xs, ys);
        if (Double.isNaN(r)) {
            throw new DomainValidationException("before", "ข้อมูลไม่มีความแปรปรวน จึงคำนวณสหสัมพันธ์ไม่ได้");
        }
        int n = xs.length;
        double p;
        if (Math.abs(r) >= 1.0) {
            p = 0.0;
        } else {
            double t = r * Math.sqrt((n - 2) / (1 - r * r));
            p = 2.0 * (1.0 - new TDistribution(n - 2).cumulativeProbability(Math.abs(t)));
        }
        // Step 3: ถดถอยเชิงเส้นอย่างง่าย
        SimpleRegression reg = new SimpleRegression();
        for (int i = 0; i < n; i++) {
            reg.addData(xs[i], ys[i]);
        }
        return new CorrelationResult(n, r, p, reg.getSlope(), reg.getIntercept(), reg.getRSquare());
    }

    /**
     * ค่าวิกฤตของการแจกแจง t สำหรับช่วงความเชื่อมั่นสองทาง.
     *
     * @param df              องศาอิสระ
     * @param confidenceLevel ระดับความเชื่อมั่น
     * @return ค่า t วิกฤต
     */
    static double tCritical(double df, double confidenceLevel) {
        // Step 1: ตรวจช่วงระดับความเชื่อมั่น
        if (confidenceLevel <= 0 || confidenceLevel >= 1) {
            throw new DomainValidationException("confidenceLevel", "ระดับความเชื่อมั่นต้องอยู่ระหว่าง 0 ถึง 1");
        }
        // Step 2: inverse CDF ที่ 1 − α/2
        return new TDistribution(df).inverseCumulativeProbability(1 - (1 - confidenceLevel) / 2);
    }

    /**
     * แปลงรายการเป็นอาร์เรย์และตรวจค่าที่ไม่ใช่ตัวเลข.
     *
     * @param values รายการ
     * @param field  ชื่อฟิลด์สำหรับข้อความ
     * @return อาร์เรย์
     */
    private static double[] toArray(List<Double> values, String field) {
        if (values == null) {
            throw new DomainValidationException(field, "ไม่มีข้อมูล");
        }
        double[] out = new double[values.size()];
        for (int i = 0; i < out.length; i++) {
            Double v = values.get(i);
            if (v == null || v.isNaN() || v.isInfinite()) {
                throw new DomainValidationException(field, "ข้อมูลลำดับที่ " + (i + 1) + " ไม่ใช่ตัวเลข");
            }
            out[i] = v;
        }
        return out;
    }
}
