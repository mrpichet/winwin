package com.example.car.domain.model;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * การตัดสินใจเลือกปัญหา 1 revision (เก็บประวัติทุกรอบใน AnalysisRound.selectionHistory).
 *
 * @param id                   รหัส
 * @param revision             ลำดับ revision ภายในรอบวิเคราะห์
 * @param selectedCandidateIds รหัสตัวเลือกที่ถูกเลือก
 * @param approverRole         บทบาทผู้อนุมัติที่ต้องการ (EPG ถ้า Organization, PM ถ้า Project)
 * @param approvedBy           รหัสผู้อนุมัติ
 * @param approvedDate         วันที่อนุมัติ
 * @param decisionSummary      สรุปผลการตัดสินใจเลือก
 * @param rationale            เหตุผลการตัดสินใจเลือก
 * @param status               สถานะการอนุมัติ
 * @param updatedAt            เวลาแก้ไขล่าสุด
 * @param updatedBy            ผู้แก้ไขล่าสุด
 * @param approvedAt           เวลาที่กดอนุมัติ
 * @param warnings             คำเตือน ณ เวลาที่อนุมัติ (เก็บเป็นหลักฐาน)
 * @param changeNote           หมายเหตุการเปลี่ยนแปลง (เช่น เหตุที่ต้องอนุมัติใหม่)
 */
public record ProblemSelection(String id, int revision, List<String> selectedCandidateIds, Role approverRole,
                               String approvedBy, LocalDate approvedDate, String decisionSummary,
                               String rationale, SelectionStatus status, OffsetDateTime updatedAt,
                               String updatedBy, OffsetDateTime approvedAt, List<String> warnings,
                               String changeNote) {

    /**
     * สร้าง ProblemSelection พร้อมทำสำเนารายการ.
     *
     * @param id                   รหัส
     * @param revision             revision
     * @param selectedCandidateIds ตัวเลือกที่ถูกเลือก
     * @param approverRole         บทบาทผู้อนุมัติ
     * @param approvedBy           ผู้อนุมัติ
     * @param approvedDate         วันที่อนุมัติ
     * @param decisionSummary      สรุปผลการตัดสินใจ
     * @param rationale            เหตุผล
     * @param status               สถานะ
     * @param updatedAt            เวลาแก้ไข
     * @param updatedBy            ผู้แก้ไข
     * @param approvedAt           เวลาอนุมัติ
     * @param warnings             คำเตือน
     * @param changeNote           หมายเหตุ
     */
    public ProblemSelection {
        // Step 1: ป้องกัน null ของรายการ
        selectedCandidateIds = selectedCandidateIds == null ? List.of() : List.copyOf(selectedCandidateIds);
        warnings = warnings == null ? List.of() : List.copyOf(warnings);
    }

    /**
     * คืนสำเนาที่เปลี่ยนสถานะเป็น "ข้อมูลเปลี่ยนหลังอนุมัติ" (กติกาข้อ 15).
     *
     * @param note หมายเหตุว่าข้อมูลใดเปลี่ยน
     * @param at   เวลาที่เปลี่ยน
     * @param by   ผู้เปลี่ยน
     * @return ProblemSelection ใหม่ที่ต้องอนุมัติใหม่
     */
    public ProblemSelection markChanged(String note, OffsetDateTime at, String by) {
        // Step 1: สร้าง revision ถัดไปโดยคงตัวเลือก/เหตุผลเดิมไว้ให้แก้ต่อ แต่ล้างข้อมูลผู้อนุมัติ
        return new ProblemSelection(id + "-r" + (revision + 1), revision + 1, selectedCandidateIds, approverRole,
                null, null, decisionSummary, rationale, SelectionStatus.CHANGED_AFTER_APPROVAL, at, by, null,
                List.of(), note);
    }
}
