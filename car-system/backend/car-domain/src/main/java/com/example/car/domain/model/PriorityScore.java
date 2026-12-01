package com.example.car.domain.model;

/**
 * คะแนนความสำคัญแบบเสริม: ผลกระทบ × ความถี่ × ความเสี่ยง (แต่ละค่า 1–5) ต้องแสดงคู่กับเหตุผลเสมอ (กติกาข้อ 8).
 *
 * @param impact    ผลกระทบ 1–5
 * @param frequency ความถี่ 1–5
 * @param risk      ความเสี่ยง 1–5
 * @param rationale เหตุผลประกอบคะแนน
 */
public record PriorityScore(int impact, int frequency, int risk, String rationale) {

    /**
     * คำนวณคะแนนรวม.
     *
     * @return impact × frequency × risk
     */
    public int score() {
        return impact * frequency * risk;
    }
}
