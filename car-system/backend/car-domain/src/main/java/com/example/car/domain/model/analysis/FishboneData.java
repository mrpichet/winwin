package com.example.car.domain.model.analysis;

import java.util.List;

/**
 * Fishbone (Ishikawa) template — วิธีระดมความคิด ไม่นับเป็นหลักฐานยืนยันสาเหตุ.
 *
 * @param problem    ปัญหาที่หัวปลา
 * @param categories กลุ่มสาเหตุ (เช่น 6M) และสาเหตุย่อย
 */
public record FishboneData(String problem, List<FishboneCategory> categories) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param problem    ปัญหา
     * @param categories กลุ่มสาเหตุ
     */
    public FishboneData {
        categories = categories == null ? List.of() : List.copyOf(categories);
    }

    /**
     * กลุ่มสาเหตุหนึ่งก้างของ Fishbone.
     *
     * @param name   ชื่อกลุ่ม เช่น Man, Method
     * @param causes สาเหตุย่อย
     */
    public record FishboneCategory(String name, List<String> causes) {

        /**
         * สร้างกลุ่มพร้อมทำสำเนารายการ.
         *
         * @param name   ชื่อกลุ่ม
         * @param causes สาเหตุย่อย
         */
        public FishboneCategory {
            causes = causes == null ? List.of() : List.copyOf(causes);
        }
    }
}
