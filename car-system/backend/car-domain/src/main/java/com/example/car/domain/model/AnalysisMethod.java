package com.example.car.domain.model;

import java.util.Set;

/**
 * วิธีวิเคราะห์ใน Analysis Method Catalog.
 *
 * @param id            รหัสวิธี
 * @param name          ชื่อวิธี
 * @param stages        ขั้นตอนที่ใช้ได้
 * @param suitableFor   คำอธิบายสั้นว่าเหมาะกับกรณีไหน
 * @param limitations   ข้อจำกัด
 * @param resultType    ประเภทผลลัพธ์
 * @param brainstorming เป็นวิธีระดมความคิดหรือไม่ (ไม่นับเป็นหลักฐานยืนยันสาเหตุ)
 * @param toolLevel     ระดับการรองรับในระบบ
 * @param kind          ชนิดเครื่องมือในระบบที่ผูกกับวิธีนี้ (อาจเป็น null)
 * @param active        ยังใช้งานอยู่หรือไม่
 */
public record AnalysisMethod(String id, String name, Set<AnalysisStage> stages, String suitableFor,
                             String limitations, String resultType, boolean brainstorming,
                             ToolLevel toolLevel, AnalysisKind kind, boolean active) {

    /**
     * สร้างวิธีวิเคราะห์พร้อมทำสำเนาชุดขั้นตอน.
     *
     * @param id            รหัสวิธี
     * @param name          ชื่อวิธี
     * @param stages        ขั้นตอนที่ใช้ได้
     * @param suitableFor   เหมาะกับกรณีไหน
     * @param limitations   ข้อจำกัด
     * @param resultType    ประเภทผลลัพธ์
     * @param brainstorming เป็นวิธีระดมความคิดหรือไม่
     * @param toolLevel     ระดับการรองรับ
     * @param kind          ชนิดเครื่องมือ
     * @param active        ใช้งานอยู่หรือไม่
     */
    public AnalysisMethod {
        // Step 1: ป้องกัน null
        stages = stages == null ? Set.of() : Set.copyOf(stages);
    }
}
