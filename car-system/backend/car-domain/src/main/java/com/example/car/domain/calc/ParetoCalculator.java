package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.ParetoInput;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * คำนวณ Pareto: เรียงตาม score (Freq. × Wt.) จากมากไปน้อย แล้วคำนวณ Cum. และ Cum. %.
 * <p>กฎการปัดเศษ: Cum. % = สะสม ÷ ผลรวม × 100 คำนวณด้วย BigDecimal แล้วปัดทศนิยม 2 ตำแหน่งแบบ HALF_UP
 * (เช่น 54/58 = 93.103... → 93.10, 57/58 = 98.275... → 98.28). เมื่อเท่ากันให้เรียงตามความถี่มากกว่า แล้วตาม No.</p>
 */
public final class ParetoCalculator {

    /** ข้อความเมื่อผลรวมเป็นศูนย์ */
    public static final String ZERO_TOTAL_MESSAGE =
            "ผลรวม Freq. × Wt. เป็น 0 จึงไม่สามารถคำนวณ Cum. % ได้ กรุณากรอกความถี่อย่างน้อย 1 รายการ";

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private ParetoCalculator() {
    }

    /**
     * คำนวณ Pareto จากรายการนำเข้า.
     *
     * @param inputs รายการหมวด ความถี่ และน้ำหนัก
     * @return ผล Pareto ที่เรียงแล้วพร้อมค่าสะสม
     */
    public static ParetoResult compute(List<ParetoInput> inputs) {
        // Step 1: เรียงตาม score มาก→น้อย, ความถี่มาก→น้อย, No. น้อย→มาก (deterministic)
        List<ParetoInput> sorted = new ArrayList<>(inputs);
        sorted.sort(Comparator.comparing(ParetoCalculator::score).reversed()
                .thenComparing(Comparator.comparingInt(ParetoInput::frequency).reversed())
                .thenComparingInt(ParetoInput::no));

        // Step 2: หาผลรวมทั้งหมด
        BigDecimal total = sorted.stream().map(ParetoCalculator::score).reduce(BigDecimal.ZERO, BigDecimal::add);
        boolean zeroTotal = total.signum() == 0;

        // Step 3: สะสมค่าและคำนวณร้อยละ (ไม่หารเมื่อผลรวมเป็น 0)
        List<ParetoRow> rows = new ArrayList<>();
        BigDecimal cumulative = BigDecimal.ZERO;
        int rank = 1;
        for (ParetoInput in : sorted) {
            BigDecimal s = score(in);
            cumulative = cumulative.add(s);
            BigDecimal pct = zeroTotal ? null
                    : cumulative.multiply(BigDecimal.valueOf(100)).divide(total, 2, RoundingMode.HALF_UP);
            rows.add(new ParetoRow(rank++, in.id(), in.no(), in.category(), in.frequency(), in.weight(),
                    s.stripTrailingZeros(), cumulative.stripTrailingZeros(), pct));
        }

        // Step 4: คืนผลพร้อมข้อความแจ้งกรณีผลรวมเป็น 0
        return new ParetoResult(rows, total.stripTrailingZeros(), zeroTotal ? ZERO_TOTAL_MESSAGE : null);
    }

    /**
     * คำนวณ score ของแถว = frequency × weight.
     *
     * @param in แถวข้อมูล
     * @return score แบบ BigDecimal
     */
    public static BigDecimal score(ParetoInput in) {
        return BigDecimal.valueOf(in.frequency()).multiply(BigDecimal.valueOf(in.weight()));
    }
}
