package com.example.car.domain.model;

/**
 * คำอธิบายระดับคะแนน 1–5 (ใช้กับผลกระทบ/ความถี่/ความเสี่ยง/ความมั่นใจ).
 *
 * @param level       ระดับ 1–5
 * @param label       ชื่อระดับ
 * @param description คำอธิบาย
 */
public record ScoreLevel(int level, String label, String description) {
}
