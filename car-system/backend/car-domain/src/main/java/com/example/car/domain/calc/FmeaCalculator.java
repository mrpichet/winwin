package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.FmeaItem;

import java.util.Comparator;
import java.util.List;

/**
 * คำนวณ RPN ของ FMEA และไฮไลต์รายการที่ Severity สูงแม้ RPN รวมไม่สูง.
 * คะแนนเป็นข้อมูลประกอบการตัดสินใจเท่านั้น ไม่ใช้ตัดสินอัตโนมัติ (กติกาข้อ 8).
 */
public final class FmeaCalculator {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private FmeaCalculator() {
    }

    /**
     * คำนวณ RPN ของหนึ่งแถว.
     *
     * @param item รายการ FMEA
     * @return severity × occurrence × detection
     */
    public static int rpn(FmeaItem item) {
        return item.severity() * item.occurrence() * item.detection();
    }

    /**
     * คำนวณผล FMEA ทุกแถว เรียงตาม RPN มาก→น้อย (เท่ากันเรียงตาม Severity).
     *
     * @param items             รายการ FMEA
     * @param highSeverityLevel Severity ตั้งแต่ค่านี้ถือว่าสูง
     * @param rpnThreshold      RPN ตั้งแต่ค่านี้ถือว่าสูง
     * @return ผลคำนวณที่เรียงแล้ว
     */
    public static List<FmeaRow> compute(List<FmeaItem> items, int highSeverityLevel, int rpnThreshold) {
        // Step 1: คำนวณค่าต่อแถว
        // Step 2: กำหนดธงไฮไลต์ (Severity สูงแต่ RPN ต่ำกว่าเกณฑ์)
        // Step 3: เรียงตาม RPN แล้ว Severity
        return items.stream().map(i -> {
                    int rpn = rpn(i);
                    boolean highSev = i.severity() >= highSeverityLevel;
                    boolean highRpn = rpn >= rpnThreshold;
                    boolean missing = isBlank(i.severityRationale()) || isBlank(i.occurrenceRationale())
                            || isBlank(i.detectionRationale());
                    return new FmeaRow(i, rpn, highRpn, highSev, highSev && !highRpn, missing);
                })
                .sorted(Comparator.comparingInt(FmeaRow::rpn).reversed()
                        .thenComparing(Comparator.comparingInt((FmeaRow r) -> r.item().severity()).reversed()))
                .toList();
    }

    /**
     * ตรวจข้อความว่าง.
     *
     * @param s ข้อความ
     * @return true ถ้า null หรือว่าง
     */
    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
