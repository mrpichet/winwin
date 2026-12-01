package com.example.car.domain.model;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * ประวัติการ Reopen.
 *
 * @param at       เวลา
 * @param actorId  ผู้ Reopen
 * @param reason   เหตุผล
 * @param evidence หลักฐานการเกิดซ้ำ
 * @param newRound หมายเลขรอบวิเคราะห์ใหม่
 */
public record ReopenRecord(OffsetDateTime at, String actorId, String reason, List<Evidence> evidence, int newRound) {

    /**
     * สร้างประวัติพร้อมทำสำเนารายการหลักฐาน.
     *
     * @param at       เวลา
     * @param actorId  ผู้ Reopen
     * @param reason   เหตุผล
     * @param evidence หลักฐาน
     * @param newRound รอบใหม่
     */
    public ReopenRecord {
        evidence = evidence == null ? List.of() : List.copyOf(evidence);
    }
}
