package com.example.car.domain.calc;

import java.math.BigDecimal;

/**
 * แถวผลลัพธ์ Pareto หลังเรียงลำดับ.
 *
 * @param rank              อันดับหลังเรียง (1 = คะแนนสูงสุด)
 * @param id                รหัสอ้างอิง
 * @param no                ลำดับเดิม (No.)
 * @param category          ชื่อหมวด (Problem Category)
 * @param frequency         ความถี่
 * @param weight            น้ำหนัก
 * @param score             Freq. × Wt.
 * @param cumulative        Cum. (Freq. × Wt.)
 * @param cumulativePercent Cum. % (ปัดทศนิยม 2 ตำแหน่งแบบ HALF_UP) หรือ null เมื่อผลรวมเป็น 0
 */
public record ParetoRow(int rank, String id, int no, String category, int frequency, double weight,
                        BigDecimal score, BigDecimal cumulative, BigDecimal cumulativePercent) {
}
