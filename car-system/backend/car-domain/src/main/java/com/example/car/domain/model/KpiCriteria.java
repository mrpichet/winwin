package com.example.car.domain.model;

/**
 * เกณฑ์ผ่าน/ไม่ผ่านของ KPI ที่ต้องกำหนดก่อนเริ่มดำเนินการ (กติกาข้อ 5).
 *
 * @param metricName    ชื่อตัวชี้วัด
 * @param definition    นิยามตัวชี้วัด (ต้องใช้นิยามเดียวกันก่อน–หลัง)
 * @param dataSource    แหล่งข้อมูล
 * @param baseline      ค่าก่อนดำเนินการ
 * @param target        ค่าเป้าหมาย/เกณฑ์
 * @param comparator    ตัวเปรียบเทียบ
 * @param minSampleSize ขนาดตัวอย่างขั้นต่ำที่ควรมี (ไม่บังคับ)
 */
public record KpiCriteria(String metricName, String definition, String dataSource, Double baseline, Double target,
                          KpiComparator comparator, Integer minSampleSize) {

    /**
     * ตรวจว่ากำหนดเกณฑ์ครบพอจะใช้ตัดสินได้หรือไม่.
     *
     * @return true ถ้ามีชื่อ นิยาม ค่าเป้าหมาย และตัวเปรียบเทียบ
     */
    public boolean isComplete() {
        return metricName != null && !metricName.isBlank() && definition != null && !definition.isBlank()
                && target != null && comparator != null;
    }

    /**
     * ตรวจว่าค่าที่วัดได้ผ่านเกณฑ์หรือไม่ (ใช้เป็นข้อมูลประกอบเท่านั้น ผู้ทบทวนเป็นผู้ตัดสิน).
     *
     * @param measured ค่าที่วัดได้
     * @return true ถ้าผ่านเกณฑ์ตามตัวเปรียบเทียบ
     */
    public boolean meets(double measured) {
        // Step 1: ถ้าเกณฑ์ไม่ครบถือว่ายังไม่ผ่าน
        if (!isComplete()) {
            return false;
        }
        // Step 2: เปรียบเทียบตามชนิดตัวเปรียบเทียบ (pattern matching for switch)
        return switch (comparator) {
            case LTE -> measured <= target;
            case GTE -> measured >= target;
            case LT -> measured < target;
            case GT -> measured > target;
        };
    }
}
