package com.example.car.domain.model;

import java.time.OffsetDateTime;

/**
 * ประวัติการย้ายสถานะหนึ่งครั้ง.
 *
 * @param from    สถานะต้นทาง
 * @param to      สถานะปลายทาง
 * @param at      เวลา
 * @param actorId ผู้กระทำ
 * @param reason  เหตุผล (ถ้ามี)
 * @param roundNo รอบวิเคราะห์ ณ ขณะนั้น
 */
public record StatusChange(CarStatus from, CarStatus to, OffsetDateTime at, String actorId, String reason,
                           int roundNo) {
}
