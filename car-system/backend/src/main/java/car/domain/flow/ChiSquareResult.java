package car.domain.flow;

import java.util.List;

/**
 * ผลการทดสอบ chi-square goodness-of-fit (H0: ความถี่กระจายสม่ำเสมอทุกหมวด).
 *
 * @param alpha            ระดับนัยสำคัญ
 * @param rows             ตารางรายหมวด (เรียงตามลำดับ Score)
 * @param chiSquare        ค่าสถิติ χ² (null ถ้าทดสอบไม่ได้)
 * @param degreesOfFreedom df = k − 1
 * @param pValue           p-value (null ถ้าทดสอบไม่ได้)
 * @param criticalResidual ค่าวิกฤตของ standardized residual (z สองหาง)
 * @param rejectH0         p &lt; alpha
 * @param testable         มีอย่างน้อย 2 หมวดและความถี่รวม &gt; 0
 * @param conclusion       สรุปผลภาษาไทย
 * @param warnings         คำเตือน (หมวดน้อยกว่า 2, expected &lt; 5)
 */
public record ChiSquareResult(double alpha, List<ChiSquareRow> rows, Double chiSquare, int degreesOfFreedom,
                              Double pValue, double criticalResidual, boolean rejectH0, boolean testable,
                              String conclusion, List<String> warnings) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public ChiSquareResult {
        rows = List.copyOf(rows);
        warnings = List.copyOf(warnings);
    }
}
