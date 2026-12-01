package com.example.car.domain.model;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * ผลติดตามการเกิดซ้ำหลังปิด CAR (บันทึกได้แม้ CAR ปิดแล้ว ภายในช่วงติดตาม).
 *
 * @param id          รหัส
 * @param checkDate   วันที่ตรวจ
 * @param recurred    พบการเกิดซ้ำหรือไม่
 * @param note        บันทึก
 * @param evidenceUrl ลิงก์หลักฐาน
 * @param recordedBy  ผู้บันทึก
 * @param recordedAt  เวลาบันทึก
 */
public record RecurrenceCheck(String id, LocalDate checkDate, boolean recurred, String note, String evidenceUrl,
                              String recordedBy, OffsetDateTime recordedAt) {
}
