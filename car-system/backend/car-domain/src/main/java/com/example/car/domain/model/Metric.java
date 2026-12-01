package com.example.car.domain.model;

/**
 * ตัวชี้วัด/baseline ของ CAR (USL/LSL ใช้บันทึกอย่างเดียว ยังไม่คำนวณ Sigma level หรือ Cp/Cpk).
 *
 * @param id             รหัส
 * @param name           ชื่อตัวชี้วัด
 * @param definition     นิยามตัวชี้วัด
 * @param unit           หน่วย
 * @param baseline       ค่าฐาน
 * @param target         ค่าเป้าหมาย
 * @param usl            Upper Specification Limit (ไม่บังคับ)
 * @param lsl            Lower Specification Limit (ไม่บังคับ)
 * @param ppbRef         อ้างอิง PPB (ไม่บังคับ)
 * @param adjustmentNote หมายเหตุการปรับค่า เช่น "ปรับ USL/LSL ของ PPB#4 และ PPB#5"
 * @param dataSource     แหล่งข้อมูล
 */
public record Metric(String id, String name, String definition, String unit, Double baseline, Double target,
                     Double usl, Double lsl, String ppbRef, String adjustmentNote, String dataSource) {
}
