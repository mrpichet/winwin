package com.example.car.domain.model;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * ผลตรวจประสิทธิผลของมาตรการหนึ่งครั้ง ("ดำเนินการเสร็จ" ไม่เท่ากับ "ตรวจผ่าน" — กติกาข้อ 6).
 *
 * @param id             รหัส
 * @param measuredValue  ค่าที่วัดได้หลังดำเนินการ
 * @param sampleSize     ขนาดตัวอย่าง
 * @param dataSource     แหล่งข้อมูล
 * @param sameDefinition ยืนยันว่าใช้นิยามตัวชี้วัดเดียวกับก่อนดำเนินการ (กติกาข้อ 12)
 * @param comment        ความเห็นผู้บันทึก
 * @param evidence       หลักฐาน
 * @param recordedBy     ผู้บันทึก
 * @param recordedAt     เวลาบันทึก
 * @param meetsCriteria  ผลเทียบเกณฑ์อัตโนมัติ (ข้อมูลประกอบเท่านั้น)
 * @param verdict        คำตัดสินของผู้ทบทวน
 * @param reviewedBy     ผู้ทบทวน
 * @param reviewedAt     เวลาทบทวน
 * @param reviewComment  ความเห็นผู้ทบทวน
 * @param warnings       คำเตือน (เช่น ตัวอย่างน้อย)
 */
public record EffectivenessCheck(String id, double measuredValue, int sampleSize, String dataSource,
                                 boolean sameDefinition, String comment, List<Evidence> evidence, String recordedBy,
                                 OffsetDateTime recordedAt, boolean meetsCriteria, Verdict verdict,
                                 String reviewedBy, OffsetDateTime reviewedAt, String reviewComment,
                                 List<String> warnings) {

    /**
     * สร้างผลตรวจพร้อมทำสำเนารายการ.
     *
     * @param id             รหัส
     * @param measuredValue  ค่าที่วัดได้
     * @param sampleSize     ขนาดตัวอย่าง
     * @param dataSource     แหล่งข้อมูล
     * @param sameDefinition ใช้นิยามเดียวกัน
     * @param comment        ความเห็น
     * @param evidence       หลักฐาน
     * @param recordedBy     ผู้บันทึก
     * @param recordedAt     เวลาบันทึก
     * @param meetsCriteria  ผลเทียบเกณฑ์
     * @param verdict        คำตัดสิน
     * @param reviewedBy     ผู้ทบทวน
     * @param reviewedAt     เวลาทบทวน
     * @param reviewComment  ความเห็นผู้ทบทวน
     * @param warnings       คำเตือน
     */
    public EffectivenessCheck {
        evidence = evidence == null ? List.of() : List.copyOf(evidence);
        warnings = warnings == null ? List.of() : List.copyOf(warnings);
        verdict = verdict == null ? Verdict.PENDING : verdict;
    }

    /**
     * คืนสำเนาที่บันทึกคำตัดสินของผู้ทบทวนแล้ว.
     *
     * @param v       คำตัดสิน PASS/FAIL
     * @param by      ผู้ทบทวน
     * @param at      เวลา
     * @param comment ความเห็น
     * @return ผลตรวจที่มีคำตัดสิน
     */
    public EffectivenessCheck withVerdict(Verdict v, String by, OffsetDateTime at, String comment) {
        return new EffectivenessCheck(id, measuredValue, sampleSize, dataSource, sameDefinition, this.comment,
                evidence, recordedBy, recordedAt, meetsCriteria, v, by, at, comment, warnings);
    }
}
