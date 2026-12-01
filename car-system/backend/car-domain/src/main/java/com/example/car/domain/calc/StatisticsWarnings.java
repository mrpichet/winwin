package com.example.car.domain.calc;

import com.example.car.domain.model.StatTestKind;
import com.example.car.domain.model.analysis.StatisticsData;

import java.util.ArrayList;
import java.util.List;

/**
 * สร้างคำเตือนสำหรับผลทางสถิติตามกติกาข้อ 12 (pure function ทดสอบได้).
 */
public final class StatisticsWarnings {

    /** คำเตือนมาตรฐานสำหรับ correlation */
    public static final String CORRELATION_WARNING =
            "ผลแบบ correlation แสดงความสัมพันธ์เท่านั้น ยังไม่ยืนยันเหตุและผล ต้องมีหลักฐานอื่นประกอบ";
    /** คำเตือนว่าผลสถิติไม่แทนการอนุมัติ */
    public static final String NOT_APPROVAL =
            "ผลทางสถิติเป็นหลักฐานประกอบ ไม่แทนการอนุมัติของผู้ทบทวน";

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private StatisticsWarnings() {
    }

    /**
     * สร้างรายการคำเตือนของชุดข้อมูลสถิติ.
     *
     * @param data          ข้อมูลนำเข้า
     * @param minSampleSize ขนาดตัวอย่างที่ต่ำกว่านี้ให้เตือน
     * @return รายการคำเตือนภาษาไทย
     */
    public static List<String> of(StatisticsData data, int minSampleSize) {
        List<String> w = new ArrayList<>();
        // Step 1: ตัวอย่างน้อย
        int n1 = data.before().size();
        int n2 = data.after().size();
        if (n1 < minSampleSize || (data.kind() != StatTestKind.DESCRIPTIVE && n2 < minSampleSize)) {
            w.add("ขนาดตัวอย่างน้อย (n=" + n1 + (data.kind() == StatTestKind.DESCRIPTIVE ? "" : ", " + n2)
                    + ") น้อยกว่า " + minSampleSize + " ผลอาจไม่น่าเชื่อถือ ควรเก็บข้อมูลเพิ่ม");
        }
        // Step 2: นิยามตัวชี้วัด/แหล่งข้อมูล
        if (data.metricDefinition() == null || data.metricDefinition().isBlank()) {
            w.add("ยังไม่ได้ระบุนิยามตัวชี้วัด");
        }
        if (data.dataSource() == null || data.dataSource().isBlank()) {
            w.add("ยังไม่ได้ระบุแหล่งข้อมูล");
        }
        if (data.kind() != StatTestKind.DESCRIPTIVE && data.kind() != StatTestKind.CORRELATION
                && !data.sameDefinitionConfirmed()) {
            w.add("ยังไม่ได้ยืนยันว่าข้อมูลก่อน–หลังใช้นิยามตัวชี้วัดเดียวกัน");
        }
        // Step 3: correlation ไม่ยืนยันเหตุและผล
        if (data.kind() == StatTestKind.CORRELATION) {
            w.add(CORRELATION_WARNING);
        }
        // Step 4: ผลสถิติไม่แทนการอนุมัติ
        w.add(NOT_APPROVAL);
        return w;
    }
}
