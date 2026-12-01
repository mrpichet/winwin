package com.example.car.domain.model.analysis;

import java.util.List;

/**
 * 5 Whys template — วิธีระดมความคิด ไม่นับเป็นหลักฐานยืนยันสาเหตุ.
 *
 * @param problem   ปัญหาตั้งต้น
 * @param whys      คำตอบของ "ทำไม" แต่ละชั้น
 * @param rootCause สาเหตุราก (สมมติฐาน)
 */
public record FiveWhysData(String problem, List<String> whys, String rootCause) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param problem   ปัญหา
     * @param whys      คำตอบแต่ละชั้น
     * @param rootCause สาเหตุราก
     */
    public FiveWhysData {
        whys = whys == null ? List.of() : List.copyOf(whys);
    }
}
