package com.example.car.domain.model;

import java.math.BigDecimal;

/**
 * ปัญหาหรือ Defect ที่เป็นตัวเลือกในการคัดเลือกปัญหา.
 *
 * @param id          รหัส
 * @param no          ลำดับที่ผู้ใช้กำหนด
 * @param category    ชื่อปัญหา (Problem Category)
 * @param description รายละเอียด
 * @param frequency   ความถี่ (จำนวนเต็ม &gt;= 0)
 * @param weight      น้ำหนัก (&gt; 0 ค่าเริ่มต้น 1)
 * @param source      แหล่งข้อมูล/Evidence
 */
public record ProblemCandidate(String id, int no, String category, String description, int frequency,
                               double weight, String source) {

    /**
     * คำนวณคะแนน = frequency × weight ด้วย BigDecimal เพื่อหลีกเลี่ยงความคลาดเคลื่อนของทศนิยม.
     *
     * @return คะแนนของตัวเลือก
     */
    public BigDecimal score() {
        // Step 1: แปลงเป็น BigDecimal แล้วคูณ
        return BigDecimal.valueOf(frequency).multiply(BigDecimal.valueOf(weight));
    }
}
