package com.example.car.domain.model.analysis;

/**
 * รายการ FMEA หนึ่งแถว พร้อมเหตุผลต่อคะแนน (กติกาข้อ 8). คะแนนแต่ละด้าน 1–10.
 *
 * @param id                  รหัส
 * @param failureMode         รูปแบบความล้มเหลว
 * @param effect              ผลกระทบ
 * @param cause               สาเหตุที่เป็นไปได้
 * @param severity            ความรุนแรง 1–10
 * @param severityRationale   เหตุผลของคะแนนความรุนแรง
 * @param occurrence          โอกาสเกิด 1–10
 * @param occurrenceRationale เหตุผลของคะแนนโอกาสเกิด
 * @param detection           ความสามารถในการตรวจพบ 1–10 (10 = ตรวจพบยาก)
 * @param detectionRationale  เหตุผลของคะแนนการตรวจพบ
 */
public record FmeaItem(String id, String failureMode, String effect, String cause, int severity,
                       String severityRationale, int occurrence, String occurrenceRationale, int detection,
                       String detectionRationale) {
}
