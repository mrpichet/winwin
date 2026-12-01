package com.example.car.domain.model;

/**
 * เทมเพลตตัวชี้วัด.
 *
 * @param id         รหัส
 * @param name       ชื่อ
 * @param definition นิยาม
 * @param unit       หน่วย
 * @param comparator ตัวเปรียบเทียบที่แนะนำ
 */
public record MetricTemplate(String id, String name, String definition, String unit, KpiComparator comparator) {
}
