package com.example.car.domain.model;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * สาเหตุ (Cause) หนึ่งข้อ เลือกได้หลายวิธีวิเคราะห์ และทุกวิธีต้องแนบผลเป็น Evidence.
 */
public final class Cause {

    /** รหัส */
    private String id;
    /** คำอธิบายสาเหตุ */
    private String description;
    /** หมวดสาเหตุ (เช่น ก้างของ Fishbone) */
    private String category;
    /** ผู้วิเคราะห์ */
    private String analystId;
    /** วิธีวิเคราะห์ที่ใช้ */
    private List<String> methodIds = new ArrayList<>();
    /** หลักฐาน */
    private List<Evidence> evidence = new ArrayList<>();
    /** ผลวิเคราะห์ที่สนับสนุน (เช่น สถิติ/FMEA) */
    private List<String> analysisIds = new ArrayList<>();
    /** ระดับความมั่นใจ 1–5 (ต้องมีเหตุผลประกอบ) */
    private Integer confidence;
    /** เหตุผลของระดับความมั่นใจ */
    private String confidenceRationale;
    /** สถานะ */
    private CauseStatus status = CauseStatus.HYPOTHESIS;
    /** เวลาที่ขอยืนยัน */
    private OffsetDateTime requestedAt;
    /** ผู้อนุมัติยืนยันสาเหตุ */
    private String confirmedBy;
    /** เวลายืนยัน */
    private OffsetDateTime confirmedAt;
    /** ความเห็นผู้ทบทวน */
    private String reviewComment;
    /** คำเตือนตอนอนุมัติ (เช่น ผู้อนุมัติคนเดียวกับผู้วิเคราะห์) */
    private List<String> approvalWarnings = new ArrayList<>();

    /**
     * สร้างอ็อบเจกต์ว่าง (ใช้โดยตัวแปลง JSON และโค้ดที่สร้างทีละฟิลด์).
     */
    public Cause() {
        // Step 1: ไม่มีการกำหนดค่าเพิ่มเติม ค่าเริ่มต้นกำหนดที่ตัวฟิลด์แล้ว
    }

    /**
     * อ่านค่า: รหัส
     *
     * @return รหัส
     */
    public String getId() {
        return id;
    }

    /**
     * กำหนดค่า: รหัส
     *
     * @param id รหัส
     */
    public void setId(String id) {
        this.id = id;
    }

    /**
     * อ่านค่า: คำอธิบายสาเหตุ
     *
     * @return คำอธิบายสาเหตุ
     */
    public String getDescription() {
        return description;
    }

    /**
     * กำหนดค่า: คำอธิบายสาเหตุ
     *
     * @param description คำอธิบายสาเหตุ
     */
    public void setDescription(String description) {
        this.description = description;
    }

    /**
     * อ่านค่า: หมวดสาเหตุ (เช่น ก้างของ Fishbone)
     *
     * @return หมวดสาเหตุ (เช่น ก้างของ Fishbone)
     */
    public String getCategory() {
        return category;
    }

    /**
     * กำหนดค่า: หมวดสาเหตุ (เช่น ก้างของ Fishbone)
     *
     * @param category หมวดสาเหตุ (เช่น ก้างของ Fishbone)
     */
    public void setCategory(String category) {
        this.category = category;
    }

    /**
     * อ่านค่า: ผู้วิเคราะห์
     *
     * @return ผู้วิเคราะห์
     */
    public String getAnalystId() {
        return analystId;
    }

    /**
     * กำหนดค่า: ผู้วิเคราะห์
     *
     * @param analystId ผู้วิเคราะห์
     */
    public void setAnalystId(String analystId) {
        this.analystId = analystId;
    }

    /**
     * อ่านค่า: วิธีวิเคราะห์ที่ใช้
     *
     * @return วิธีวิเคราะห์ที่ใช้
     */
    public List<String> getMethodIds() {
        return methodIds;
    }

    /**
     * กำหนดค่า: วิธีวิเคราะห์ที่ใช้
     *
     * @param methodIds วิธีวิเคราะห์ที่ใช้
     */
    public void setMethodIds(List<String> methodIds) {
        this.methodIds = methodIds == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(methodIds);
    }

    /**
     * อ่านค่า: หลักฐาน
     *
     * @return หลักฐาน
     */
    public List<Evidence> getEvidence() {
        return evidence;
    }

    /**
     * กำหนดค่า: หลักฐาน
     *
     * @param evidence หลักฐาน
     */
    public void setEvidence(List<Evidence> evidence) {
        this.evidence = evidence == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(evidence);
    }

    /**
     * อ่านค่า: ผลวิเคราะห์ที่สนับสนุน (เช่น สถิติ/FMEA)
     *
     * @return ผลวิเคราะห์ที่สนับสนุน (เช่น สถิติ/FMEA)
     */
    public List<String> getAnalysisIds() {
        return analysisIds;
    }

    /**
     * กำหนดค่า: ผลวิเคราะห์ที่สนับสนุน (เช่น สถิติ/FMEA)
     *
     * @param analysisIds ผลวิเคราะห์ที่สนับสนุน (เช่น สถิติ/FMEA)
     */
    public void setAnalysisIds(List<String> analysisIds) {
        this.analysisIds = analysisIds == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(analysisIds);
    }

    /**
     * อ่านค่า: ระดับความมั่นใจ 1–5 (ต้องมีเหตุผลประกอบ)
     *
     * @return ระดับความมั่นใจ 1–5 (ต้องมีเหตุผลประกอบ)
     */
    public Integer getConfidence() {
        return confidence;
    }

    /**
     * กำหนดค่า: ระดับความมั่นใจ 1–5 (ต้องมีเหตุผลประกอบ)
     *
     * @param confidence ระดับความมั่นใจ 1–5 (ต้องมีเหตุผลประกอบ)
     */
    public void setConfidence(Integer confidence) {
        this.confidence = confidence;
    }

    /**
     * อ่านค่า: เหตุผลของระดับความมั่นใจ
     *
     * @return เหตุผลของระดับความมั่นใจ
     */
    public String getConfidenceRationale() {
        return confidenceRationale;
    }

    /**
     * กำหนดค่า: เหตุผลของระดับความมั่นใจ
     *
     * @param confidenceRationale เหตุผลของระดับความมั่นใจ
     */
    public void setConfidenceRationale(String confidenceRationale) {
        this.confidenceRationale = confidenceRationale;
    }

    /**
     * อ่านค่า: สถานะ
     *
     * @return สถานะ
     */
    public CauseStatus getStatus() {
        return status;
    }

    /**
     * กำหนดค่า: สถานะ
     *
     * @param status สถานะ
     */
    public void setStatus(CauseStatus status) {
        this.status = status;
    }

    /**
     * อ่านค่า: เวลาที่ขอยืนยัน
     *
     * @return เวลาที่ขอยืนยัน
     */
    public OffsetDateTime getRequestedAt() {
        return requestedAt;
    }

    /**
     * กำหนดค่า: เวลาที่ขอยืนยัน
     *
     * @param requestedAt เวลาที่ขอยืนยัน
     */
    public void setRequestedAt(OffsetDateTime requestedAt) {
        this.requestedAt = requestedAt;
    }

    /**
     * อ่านค่า: ผู้อนุมัติยืนยันสาเหตุ
     *
     * @return ผู้อนุมัติยืนยันสาเหตุ
     */
    public String getConfirmedBy() {
        return confirmedBy;
    }

    /**
     * กำหนดค่า: ผู้อนุมัติยืนยันสาเหตุ
     *
     * @param confirmedBy ผู้อนุมัติยืนยันสาเหตุ
     */
    public void setConfirmedBy(String confirmedBy) {
        this.confirmedBy = confirmedBy;
    }

    /**
     * อ่านค่า: เวลายืนยัน
     *
     * @return เวลายืนยัน
     */
    public OffsetDateTime getConfirmedAt() {
        return confirmedAt;
    }

    /**
     * กำหนดค่า: เวลายืนยัน
     *
     * @param confirmedAt เวลายืนยัน
     */
    public void setConfirmedAt(OffsetDateTime confirmedAt) {
        this.confirmedAt = confirmedAt;
    }

    /**
     * อ่านค่า: ความเห็นผู้ทบทวน
     *
     * @return ความเห็นผู้ทบทวน
     */
    public String getReviewComment() {
        return reviewComment;
    }

    /**
     * กำหนดค่า: ความเห็นผู้ทบทวน
     *
     * @param reviewComment ความเห็นผู้ทบทวน
     */
    public void setReviewComment(String reviewComment) {
        this.reviewComment = reviewComment;
    }

    /**
     * อ่านค่า: คำเตือนตอนอนุมัติ (เช่น ผู้อนุมัติคนเดียวกับผู้วิเคราะห์)
     *
     * @return คำเตือนตอนอนุมัติ (เช่น ผู้อนุมัติคนเดียวกับผู้วิเคราะห์)
     */
    public List<String> getApprovalWarnings() {
        return approvalWarnings;
    }

    /**
     * กำหนดค่า: คำเตือนตอนอนุมัติ (เช่น ผู้อนุมัติคนเดียวกับผู้วิเคราะห์)
     *
     * @param approvalWarnings คำเตือนตอนอนุมัติ (เช่น ผู้อนุมัติคนเดียวกับผู้วิเคราะห์)
     */
    public void setApprovalWarnings(List<String> approvalWarnings) {
        this.approvalWarnings = approvalWarnings == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(approvalWarnings);
    }

}
