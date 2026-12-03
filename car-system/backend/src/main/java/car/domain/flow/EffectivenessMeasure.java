package car.domain.flow;

/**
 * ตัวชี้วัดก่อน–หลัง (ขั้นที่ 9).
 *
 * @param id            รหัส
 * @param metric        ชื่อตัวชี้วัด
 * @param before        ค่าก่อนแก้ไข
 * @param after         ค่าหลังแก้ไข
 * @param lowerIsBetter ค่าน้อยดีกว่าหรือไม่
 */
public record EffectivenessMeasure(String id, String metric, double before, double after, boolean lowerIsBetter) {

    /**
     * ดีขึ้นหรือไม่.
     *
     * @return true ถ้าค่าหลังดีกว่าค่าก่อน
     */
    public boolean improved() {
        return lowerIsBetter ? after < before : after > before;
    }

    /**
     * ร้อยละการเปลี่ยนแปลง (บวก = ดีขึ้น).
     *
     * @return ร้อยละ หรือ null ถ้าค่าก่อนเป็น 0
     */
    public Double changePercent() {
        if (before == 0) {
            return null;
        }
        double raw = (after - before) / Math.abs(before) * 100;
        return Math.round((lowerIsBetter ? -raw : raw) * 10) / 10.0;
    }
}
