package com.example.car.domain.model.analysis;

import com.example.car.domain.model.StatTestKind;

import java.util.List;

/**
 * ข้อมูลนำเข้าการวิเคราะห์ทางสถิติที่คำนวณในระบบ (ผลคำนวณสดทุกครั้งที่อ่าน).
 * กติกาข้อ 12: ต้องบันทึกขนาดตัวอย่าง แหล่งข้อมูล และนิยามตัวชี้วัดเดียวกันก่อน–หลัง.
 *
 * @param kind                    ชนิดการวิเคราะห์
 * @param metricDefinition        นิยามตัวชี้วัด
 * @param dataSource              แหล่งข้อมูล
 * @param beforeLabel             ป้ายชุดข้อมูลแรก (ก่อน / X)
 * @param afterLabel              ป้ายชุดข้อมูลที่สอง (หลัง / Y)
 * @param before                  ชุดข้อมูลแรก
 * @param after                   ชุดข้อมูลที่สอง (อาจว่างสำหรับ DESCRIPTIVE)
 * @param confidenceLevel         ระดับความเชื่อมั่น เช่น 0.95
 * @param sameDefinitionConfirmed ยืนยันว่าใช้นิยามตัวชี้วัดเดียวกันก่อน–หลัง
 */
public record StatisticsData(StatTestKind kind, String metricDefinition, String dataSource, String beforeLabel,
                             String afterLabel, List<Double> before, List<Double> after, double confidenceLevel,
                             boolean sameDefinitionConfirmed) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param kind                    ชนิด
     * @param metricDefinition        นิยาม
     * @param dataSource              แหล่งข้อมูล
     * @param beforeLabel             ป้ายชุดแรก
     * @param afterLabel              ป้ายชุดที่สอง
     * @param before                  ชุดแรก
     * @param after                   ชุดที่สอง
     * @param confidenceLevel         ระดับความเชื่อมั่น
     * @param sameDefinitionConfirmed ใช้นิยามเดียวกัน
     */
    public StatisticsData {
        before = before == null ? List.of() : List.copyOf(before);
        after = after == null ? List.of() : List.copyOf(after);
    }
}
