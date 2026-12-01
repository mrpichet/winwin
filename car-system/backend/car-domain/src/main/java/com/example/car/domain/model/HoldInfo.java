package com.example.car.domain.model;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * ข้อมูลการพัก CAR (On Hold).
 *
 * @param reason             เหตุผล (บังคับ)
 * @param expectedReviewDate วันที่คาดว่าจะกลับมาทบทวน (บังคับ)
 * @param since              เวลาที่เริ่มพัก
 * @param heldBy             ผู้สั่งพัก
 */
public record HoldInfo(String reason, LocalDate expectedReviewDate, OffsetDateTime since, String heldBy) {
}
