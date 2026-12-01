package com.example.car.domain.model;

import com.example.car.domain.model.analysis.AnalysisArtifact;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * รอบวิเคราะห์ (AnalysisRound) เมื่อตรวจไม่ผ่านหรือ Reopen ระบบเปิดรอบใหม่และเก็บรอบเดิมไว้ทั้งหมด (กติกาข้อ 7).
 */
public final class AnalysisRound {

    /** หมายเลขรอบ เริ่มที่ 1 */
    private int number;
    /** เวลาเปิดรอบ */
    private OffsetDateTime openedAt;
    /** เหตุผลที่เปิดรอบ */
    private String openReason;
    /** ตัวเลือกปัญหา */
    private List<ProblemCandidate> problemCandidates = new ArrayList<>();
    /** ประวัติการตัดสินใจเลือกปัญหาทุก revision */
    private List<ProblemSelection> selectionHistory = new ArrayList<>();
    /** สาเหตุ */
    private List<Cause> causes = new ArrayList<>();
    /** ผลวิเคราะห์ที่แนบ */
    private List<AnalysisArtifact> analyses = new ArrayList<>();
    /** มาตรการ */
    private List<CorrectiveAction> actions = new ArrayList<>();
    /** รอบนี้ปิดแล้วหรือไม่ */
    private boolean closed;
    /** เหตุผลที่ปิดรอบ */
    private String closeReason;

    /**
     * สร้างอ็อบเจกต์ว่าง (ใช้โดยตัวแปลง JSON และโค้ดที่สร้างทีละฟิลด์).
     */
    public AnalysisRound() {
        // Step 1: ไม่มีการกำหนดค่าเพิ่มเติม ค่าเริ่มต้นกำหนดที่ตัวฟิลด์แล้ว
    }

    /**
     * อ่านค่า: หมายเลขรอบ เริ่มที่ 1
     *
     * @return หมายเลขรอบ เริ่มที่ 1
     */
    public int getNumber() {
        return number;
    }

    /**
     * กำหนดค่า: หมายเลขรอบ เริ่มที่ 1
     *
     * @param number หมายเลขรอบ เริ่มที่ 1
     */
    public void setNumber(int number) {
        this.number = number;
    }

    /**
     * อ่านค่า: เวลาเปิดรอบ
     *
     * @return เวลาเปิดรอบ
     */
    public OffsetDateTime getOpenedAt() {
        return openedAt;
    }

    /**
     * กำหนดค่า: เวลาเปิดรอบ
     *
     * @param openedAt เวลาเปิดรอบ
     */
    public void setOpenedAt(OffsetDateTime openedAt) {
        this.openedAt = openedAt;
    }

    /**
     * อ่านค่า: เหตุผลที่เปิดรอบ
     *
     * @return เหตุผลที่เปิดรอบ
     */
    public String getOpenReason() {
        return openReason;
    }

    /**
     * กำหนดค่า: เหตุผลที่เปิดรอบ
     *
     * @param openReason เหตุผลที่เปิดรอบ
     */
    public void setOpenReason(String openReason) {
        this.openReason = openReason;
    }

    /**
     * อ่านค่า: ตัวเลือกปัญหา
     *
     * @return ตัวเลือกปัญหา
     */
    public List<ProblemCandidate> getProblemCandidates() {
        return problemCandidates;
    }

    /**
     * กำหนดค่า: ตัวเลือกปัญหา
     *
     * @param problemCandidates ตัวเลือกปัญหา
     */
    public void setProblemCandidates(List<ProblemCandidate> problemCandidates) {
        this.problemCandidates = problemCandidates == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(problemCandidates);
    }

    /**
     * อ่านค่า: ประวัติการตัดสินใจเลือกปัญหาทุก revision
     *
     * @return ประวัติการตัดสินใจเลือกปัญหาทุก revision
     */
    public List<ProblemSelection> getSelectionHistory() {
        return selectionHistory;
    }

    /**
     * กำหนดค่า: ประวัติการตัดสินใจเลือกปัญหาทุก revision
     *
     * @param selectionHistory ประวัติการตัดสินใจเลือกปัญหาทุก revision
     */
    public void setSelectionHistory(List<ProblemSelection> selectionHistory) {
        this.selectionHistory = selectionHistory == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(selectionHistory);
    }

    /**
     * อ่านค่า: สาเหตุ
     *
     * @return สาเหตุ
     */
    public List<Cause> getCauses() {
        return causes;
    }

    /**
     * กำหนดค่า: สาเหตุ
     *
     * @param causes สาเหตุ
     */
    public void setCauses(List<Cause> causes) {
        this.causes = causes == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(causes);
    }

    /**
     * อ่านค่า: ผลวิเคราะห์ที่แนบ
     *
     * @return ผลวิเคราะห์ที่แนบ
     */
    public List<AnalysisArtifact> getAnalyses() {
        return analyses;
    }

    /**
     * กำหนดค่า: ผลวิเคราะห์ที่แนบ
     *
     * @param analyses ผลวิเคราะห์ที่แนบ
     */
    public void setAnalyses(List<AnalysisArtifact> analyses) {
        this.analyses = analyses == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(analyses);
    }

    /**
     * อ่านค่า: มาตรการ
     *
     * @return มาตรการ
     */
    public List<CorrectiveAction> getActions() {
        return actions;
    }

    /**
     * กำหนดค่า: มาตรการ
     *
     * @param actions มาตรการ
     */
    public void setActions(List<CorrectiveAction> actions) {
        this.actions = actions == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(actions);
    }

    /**
     * อ่านค่า: รอบนี้ปิดแล้วหรือไม่
     *
     * @return รอบนี้ปิดแล้วหรือไม่
     */
    public boolean isClosed() {
        return closed;
    }

    /**
     * กำหนดค่า: รอบนี้ปิดแล้วหรือไม่
     *
     * @param closed รอบนี้ปิดแล้วหรือไม่
     */
    public void setClosed(boolean closed) {
        this.closed = closed;
    }

    /**
     * อ่านค่า: เหตุผลที่ปิดรอบ
     *
     * @return เหตุผลที่ปิดรอบ
     */
    public String getCloseReason() {
        return closeReason;
    }

    /**
     * กำหนดค่า: เหตุผลที่ปิดรอบ
     *
     * @param closeReason เหตุผลที่ปิดรอบ
     */
    public void setCloseReason(String closeReason) {
        this.closeReason = closeReason;
    }

    /**
     * คืน ProblemSelection ล่าสุดของรอบนี้.
     *
     * @return revision ล่าสุด (ถ้ามี)
     */
    public java.util.Optional<ProblemSelection> latestSelection() {
        return selectionHistory.isEmpty() ? java.util.Optional.empty()
                : java.util.Optional.of(selectionHistory.get(selectionHistory.size() - 1));
    }

    /**
     * คืนมาตรการที่ยัง "มีผล" (ไม่รวมมาตรการที่ไม่ผ่านแล้วถูกแทนด้วยมาตรการใหม่).
     *
     * @return รายการมาตรการที่มีผล
     */
    public List<CorrectiveAction> activeActions() {
        return actions.stream().filter(a -> a.getStatus() != ActionStatus.REPLANNED).toList();
    }
}
