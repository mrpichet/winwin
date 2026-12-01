package com.example.car.domain.model;

import java.time.LocalDate;

/**
 * Problem Collection Information (1 ต่อ CAR).
 *
 * @param periodLabel           ช่วงเวลาเก็บข้อมูลแบบข้อความอิสระ เช่น "PPB#5 or Jan 11 - May 11"
 * @param periodStart           วันเริ่ม (ไม่บังคับ)
 * @param periodEnd             วันสิ้นสุด (ไม่บังคับ)
 * @param dataType              ประเภทข้อมูล (Problem | Defect ตั้งค่าได้)
 * @param organizationalFocusId รหัส Organizational Focus
 * @param remark                หมายเหตุ
 * @param description           Problem statement (หลายบรรทัด) ใช้กับกติกาข้อ 1
 * @param baselineRef           อ้างอิง PPB/Baseline เช่น "PPB#5" (ไม่บังคับ)
 */
public record ProblemCollection(String periodLabel, LocalDate periodStart, LocalDate periodEnd, String dataType,
                                String organizationalFocusId, String remark, String description,
                                String baselineRef) {

    /**
     * คืน ProblemCollection ว่าง สำหรับ CAR ที่เพิ่งสร้าง.
     *
     * @return อ็อบเจกต์ว่าง
     */
    public static ProblemCollection empty() {
        return new ProblemCollection(null, null, null, "Problem", null, null, null, null);
    }

    /**
     * ตรวจว่ามี problem statement หรือไม่.
     *
     * @return true ถ้า description ไม่ว่าง
     */
    public boolean hasProblemStatement() {
        return description != null && !description.isBlank();
    }
}
