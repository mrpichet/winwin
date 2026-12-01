package com.example.car.domain.model.analysis;

/**
 * แถวข้อมูลนำเข้า Pareto หนึ่งแถว.
 *
 * @param id        รหัสอ้างอิง (เช่น รหัส ProblemCandidate)
 * @param no        ลำดับ (No.)
 * @param category  ชื่อหมวด (Problem Category)
 * @param frequency ความถี่
 * @param weight    น้ำหนัก
 */
public record ParetoInput(String id, int no, String category, int frequency, double weight) {
}
