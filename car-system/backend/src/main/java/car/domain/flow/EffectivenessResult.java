package car.domain.flow;

import java.time.LocalDate;
import java.util.List;

/**
 * ผลตรวจประสิทธิผล (ขั้นที่ 9).
 *
 * @param measures   ตัวชี้วัด (≥ 1)
 * @param checkedOn  วันที่ตรวจ
 * @param conclusion สรุปผล
 */
public record EffectivenessResult(List<EffectivenessMeasure> measures, LocalDate checkedOn, String conclusion) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public EffectivenessResult {
        measures = measures == null ? List.of() : List.copyOf(measures);
    }

    /**
     * ทุกตัวชี้วัดดีขึ้นหรือไม่.
     *
     * @return true ถ้ามีตัวชี้วัดและดีขึ้นทั้งหมด
     */
    public boolean effective() {
        return !measures.isEmpty() && measures.stream().allMatch(EffectivenessMeasure::improved);
    }
}
