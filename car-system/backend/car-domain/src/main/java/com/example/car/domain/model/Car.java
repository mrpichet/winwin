package com.example.car.domain.model;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Aggregate root ของ CAR (Causal Analysis and Resolution).
 * <p>เป็นคลาสธรรมดา (POJO) ไม่ผูกกับ framework ใด ๆ การเปลี่ยนแปลงทั้งหมดต้องผ่าน CarWorkflowService
 * ซึ่งตรวจกติกาด้วย CarRules ก่อนบันทึกเสมอ</p>
 */
public final class Car {

    /** รหัสภายในของ CAR */
    private String id;
    /** CAR Code (ไม่ซ้ำ สร้างตามรูปแบบที่ตั้งค่าได้ แก้เป็นรหัสขององค์กรได้) */
    private String carCode;
    /** ชื่อ CAR (CAR Name) */
    private String carName;
    /** ระดับ CAR (CAR Level) */
    private CarLevel carLevel;
    /** รหัสโครงการ */
    private String projectCode;
    /** ชื่อโครงการ */
    private String projectName;
    /** รหัสเจ้าของ CAR (CAR Owner) */
    private String carOwnerId;
    /** รหัสผู้รายงาน */
    private String reporterId;
    /** ทีม */
    private String team;
    /** กระบวนการ */
    private String process;
    /** ระดับความสำคัญ */
    private Priority priority = Priority.MEDIUM;
    /** คะแนน priority แบบเสริม (ไม่บังคับ) */
    private PriorityScore priorityScore;
    /** สถานะปัจจุบัน */
    private CarStatus status = CarStatus.DRAFT;
    /** สถานะก่อนหน้า (ใช้ตอนกลับจาก On Hold) */
    private CarStatus previousStatus;
    /** ข้อมูลการพัก (เมื่อสถานะเป็น On Hold) */
    private HoldInfo hold;
    /** เป็นปัญหาที่เกิดซ้ำหรือไม่ */
    private boolean recurring;
    /** รหัส CAR ที่เกี่ยวข้อง */
    private List<String> relatedCarIds = new ArrayList<>();
    /** เวลาสร้าง */
    private OffsetDateTime createdAt;
    /** เวลาแก้ไขล่าสุด */
    private OffsetDateTime updatedAt;
    /** เวลาส่ง */
    private OffsetDateTime submittedAt;
    /** วันที่ปิด */
    private OffsetDateTime closedAt;
    /** ช่วงติดตามหลังปิด (วัน) */
    private int followUpDays = 60;
    /** เหตุผลที่ไม่รับดำเนินการ */
    private String rejectReason;
    /** หมายเลขเวอร์ชันสำหรับ optimistic concurrency */
    private long version;
    /** Problem Collection Information */
    private ProblemCollection problemCollection = ProblemCollection.empty();
    /** ตัวชี้วัด/baseline */
    private List<Metric> metrics = new ArrayList<>();
    /** หลักฐานแนบระดับ CAR */
    private List<Evidence> evidence = new ArrayList<>();
    /** รอบวิเคราะห์ทั้งหมด (เก็บประวัติครบ) */
    private List<AnalysisRound> rounds = new ArrayList<>();
    /** ผลติดตามการเกิดซ้ำหลังปิด */
    private List<RecurrenceCheck> recurrenceChecks = new ArrayList<>();
    /** ประวัติการย้ายสถานะ */
    private List<StatusChange> statusHistory = new ArrayList<>();
    /** ประวัติการ Reopen */
    private List<ReopenRecord> reopenHistory = new ArrayList<>();
    /** บทเรียนที่ได้ */
    private String lessonsLearned;
    /** รายการต้นทุน */
    private List<CostItem> costItems = new ArrayList<>();

    /**
     * สร้างอ็อบเจกต์ว่าง (ใช้โดยตัวแปลง JSON และโค้ดที่สร้างทีละฟิลด์).
     */
    public Car() {
        // Step 1: ไม่มีการกำหนดค่าเพิ่มเติม ค่าเริ่มต้นกำหนดที่ตัวฟิลด์แล้ว
    }

    /**
     * อ่านค่า: รหัสภายในของ CAR
     *
     * @return รหัสภายในของ CAR
     */
    public String getId() {
        return id;
    }

    /**
     * กำหนดค่า: รหัสภายในของ CAR
     *
     * @param id รหัสภายในของ CAR
     */
    public void setId(String id) {
        this.id = id;
    }

    /**
     * อ่านค่า: CAR Code (ไม่ซ้ำ สร้างตามรูปแบบที่ตั้งค่าได้ แก้เป็นรหัสขององค์กรได้)
     *
     * @return CAR Code (ไม่ซ้ำ สร้างตามรูปแบบที่ตั้งค่าได้ แก้เป็นรหัสขององค์กรได้)
     */
    public String getCarCode() {
        return carCode;
    }

    /**
     * กำหนดค่า: CAR Code (ไม่ซ้ำ สร้างตามรูปแบบที่ตั้งค่าได้ แก้เป็นรหัสขององค์กรได้)
     *
     * @param carCode CAR Code (ไม่ซ้ำ สร้างตามรูปแบบที่ตั้งค่าได้ แก้เป็นรหัสขององค์กรได้)
     */
    public void setCarCode(String carCode) {
        this.carCode = carCode;
    }

    /**
     * อ่านค่า: ชื่อ CAR (CAR Name)
     *
     * @return ชื่อ CAR (CAR Name)
     */
    public String getCarName() {
        return carName;
    }

    /**
     * กำหนดค่า: ชื่อ CAR (CAR Name)
     *
     * @param carName ชื่อ CAR (CAR Name)
     */
    public void setCarName(String carName) {
        this.carName = carName;
    }

    /**
     * อ่านค่า: ระดับ CAR (CAR Level)
     *
     * @return ระดับ CAR (CAR Level)
     */
    public CarLevel getCarLevel() {
        return carLevel;
    }

    /**
     * กำหนดค่า: ระดับ CAR (CAR Level)
     *
     * @param carLevel ระดับ CAR (CAR Level)
     */
    public void setCarLevel(CarLevel carLevel) {
        this.carLevel = carLevel;
    }

    /**
     * อ่านค่า: รหัสโครงการ
     *
     * @return รหัสโครงการ
     */
    public String getProjectCode() {
        return projectCode;
    }

    /**
     * กำหนดค่า: รหัสโครงการ
     *
     * @param projectCode รหัสโครงการ
     */
    public void setProjectCode(String projectCode) {
        this.projectCode = projectCode;
    }

    /**
     * อ่านค่า: ชื่อโครงการ
     *
     * @return ชื่อโครงการ
     */
    public String getProjectName() {
        return projectName;
    }

    /**
     * กำหนดค่า: ชื่อโครงการ
     *
     * @param projectName ชื่อโครงการ
     */
    public void setProjectName(String projectName) {
        this.projectName = projectName;
    }

    /**
     * อ่านค่า: รหัสเจ้าของ CAR (CAR Owner)
     *
     * @return รหัสเจ้าของ CAR (CAR Owner)
     */
    public String getCarOwnerId() {
        return carOwnerId;
    }

    /**
     * กำหนดค่า: รหัสเจ้าของ CAR (CAR Owner)
     *
     * @param carOwnerId รหัสเจ้าของ CAR (CAR Owner)
     */
    public void setCarOwnerId(String carOwnerId) {
        this.carOwnerId = carOwnerId;
    }

    /**
     * อ่านค่า: รหัสผู้รายงาน
     *
     * @return รหัสผู้รายงาน
     */
    public String getReporterId() {
        return reporterId;
    }

    /**
     * กำหนดค่า: รหัสผู้รายงาน
     *
     * @param reporterId รหัสผู้รายงาน
     */
    public void setReporterId(String reporterId) {
        this.reporterId = reporterId;
    }

    /**
     * อ่านค่า: ทีม
     *
     * @return ทีม
     */
    public String getTeam() {
        return team;
    }

    /**
     * กำหนดค่า: ทีม
     *
     * @param team ทีม
     */
    public void setTeam(String team) {
        this.team = team;
    }

    /**
     * อ่านค่า: กระบวนการ
     *
     * @return กระบวนการ
     */
    public String getProcess() {
        return process;
    }

    /**
     * กำหนดค่า: กระบวนการ
     *
     * @param process กระบวนการ
     */
    public void setProcess(String process) {
        this.process = process;
    }

    /**
     * อ่านค่า: ระดับความสำคัญ
     *
     * @return ระดับความสำคัญ
     */
    public Priority getPriority() {
        return priority;
    }

    /**
     * กำหนดค่า: ระดับความสำคัญ
     *
     * @param priority ระดับความสำคัญ
     */
    public void setPriority(Priority priority) {
        this.priority = priority;
    }

    /**
     * อ่านค่า: คะแนน priority แบบเสริม (ไม่บังคับ)
     *
     * @return คะแนน priority แบบเสริม (ไม่บังคับ)
     */
    public PriorityScore getPriorityScore() {
        return priorityScore;
    }

    /**
     * กำหนดค่า: คะแนน priority แบบเสริม (ไม่บังคับ)
     *
     * @param priorityScore คะแนน priority แบบเสริม (ไม่บังคับ)
     */
    public void setPriorityScore(PriorityScore priorityScore) {
        this.priorityScore = priorityScore;
    }

    /**
     * อ่านค่า: สถานะปัจจุบัน
     *
     * @return สถานะปัจจุบัน
     */
    public CarStatus getStatus() {
        return status;
    }

    /**
     * กำหนดค่า: สถานะปัจจุบัน
     *
     * @param status สถานะปัจจุบัน
     */
    public void setStatus(CarStatus status) {
        this.status = status;
    }

    /**
     * อ่านค่า: สถานะก่อนหน้า (ใช้ตอนกลับจาก On Hold)
     *
     * @return สถานะก่อนหน้า (ใช้ตอนกลับจาก On Hold)
     */
    public CarStatus getPreviousStatus() {
        return previousStatus;
    }

    /**
     * กำหนดค่า: สถานะก่อนหน้า (ใช้ตอนกลับจาก On Hold)
     *
     * @param previousStatus สถานะก่อนหน้า (ใช้ตอนกลับจาก On Hold)
     */
    public void setPreviousStatus(CarStatus previousStatus) {
        this.previousStatus = previousStatus;
    }

    /**
     * อ่านค่า: ข้อมูลการพัก (เมื่อสถานะเป็น On Hold)
     *
     * @return ข้อมูลการพัก (เมื่อสถานะเป็น On Hold)
     */
    public HoldInfo getHold() {
        return hold;
    }

    /**
     * กำหนดค่า: ข้อมูลการพัก (เมื่อสถานะเป็น On Hold)
     *
     * @param hold ข้อมูลการพัก (เมื่อสถานะเป็น On Hold)
     */
    public void setHold(HoldInfo hold) {
        this.hold = hold;
    }

    /**
     * อ่านค่า: เป็นปัญหาที่เกิดซ้ำหรือไม่
     *
     * @return เป็นปัญหาที่เกิดซ้ำหรือไม่
     */
    public boolean isRecurring() {
        return recurring;
    }

    /**
     * กำหนดค่า: เป็นปัญหาที่เกิดซ้ำหรือไม่
     *
     * @param recurring เป็นปัญหาที่เกิดซ้ำหรือไม่
     */
    public void setRecurring(boolean recurring) {
        this.recurring = recurring;
    }

    /**
     * อ่านค่า: รหัส CAR ที่เกี่ยวข้อง
     *
     * @return รหัส CAR ที่เกี่ยวข้อง
     */
    public List<String> getRelatedCarIds() {
        return relatedCarIds;
    }

    /**
     * กำหนดค่า: รหัส CAR ที่เกี่ยวข้อง
     *
     * @param relatedCarIds รหัส CAR ที่เกี่ยวข้อง
     */
    public void setRelatedCarIds(List<String> relatedCarIds) {
        this.relatedCarIds = relatedCarIds == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(relatedCarIds);
    }

    /**
     * อ่านค่า: เวลาสร้าง
     *
     * @return เวลาสร้าง
     */
    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    /**
     * กำหนดค่า: เวลาสร้าง
     *
     * @param createdAt เวลาสร้าง
     */
    public void setCreatedAt(OffsetDateTime createdAt) {
        this.createdAt = createdAt;
    }

    /**
     * อ่านค่า: เวลาแก้ไขล่าสุด
     *
     * @return เวลาแก้ไขล่าสุด
     */
    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    /**
     * กำหนดค่า: เวลาแก้ไขล่าสุด
     *
     * @param updatedAt เวลาแก้ไขล่าสุด
     */
    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    /**
     * อ่านค่า: เวลาส่ง
     *
     * @return เวลาส่ง
     */
    public OffsetDateTime getSubmittedAt() {
        return submittedAt;
    }

    /**
     * กำหนดค่า: เวลาส่ง
     *
     * @param submittedAt เวลาส่ง
     */
    public void setSubmittedAt(OffsetDateTime submittedAt) {
        this.submittedAt = submittedAt;
    }

    /**
     * อ่านค่า: วันที่ปิด
     *
     * @return วันที่ปิด
     */
    public OffsetDateTime getClosedAt() {
        return closedAt;
    }

    /**
     * กำหนดค่า: วันที่ปิด
     *
     * @param closedAt วันที่ปิด
     */
    public void setClosedAt(OffsetDateTime closedAt) {
        this.closedAt = closedAt;
    }

    /**
     * อ่านค่า: ช่วงติดตามหลังปิด (วัน)
     *
     * @return ช่วงติดตามหลังปิด (วัน)
     */
    public int getFollowUpDays() {
        return followUpDays;
    }

    /**
     * กำหนดค่า: ช่วงติดตามหลังปิด (วัน)
     *
     * @param followUpDays ช่วงติดตามหลังปิด (วัน)
     */
    public void setFollowUpDays(int followUpDays) {
        this.followUpDays = followUpDays;
    }

    /**
     * อ่านค่า: เหตุผลที่ไม่รับดำเนินการ
     *
     * @return เหตุผลที่ไม่รับดำเนินการ
     */
    public String getRejectReason() {
        return rejectReason;
    }

    /**
     * กำหนดค่า: เหตุผลที่ไม่รับดำเนินการ
     *
     * @param rejectReason เหตุผลที่ไม่รับดำเนินการ
     */
    public void setRejectReason(String rejectReason) {
        this.rejectReason = rejectReason;
    }

    /**
     * อ่านค่า: หมายเลขเวอร์ชันสำหรับ optimistic concurrency
     *
     * @return หมายเลขเวอร์ชันสำหรับ optimistic concurrency
     */
    public long getVersion() {
        return version;
    }

    /**
     * กำหนดค่า: หมายเลขเวอร์ชันสำหรับ optimistic concurrency
     *
     * @param version หมายเลขเวอร์ชันสำหรับ optimistic concurrency
     */
    public void setVersion(long version) {
        this.version = version;
    }

    /**
     * อ่านค่า: Problem Collection Information
     *
     * @return Problem Collection Information
     */
    public ProblemCollection getProblemCollection() {
        return problemCollection;
    }

    /**
     * กำหนดค่า: Problem Collection Information
     *
     * @param problemCollection Problem Collection Information
     */
    public void setProblemCollection(ProblemCollection problemCollection) {
        this.problemCollection = problemCollection;
    }

    /**
     * อ่านค่า: ตัวชี้วัด/baseline
     *
     * @return ตัวชี้วัด/baseline
     */
    public List<Metric> getMetrics() {
        return metrics;
    }

    /**
     * กำหนดค่า: ตัวชี้วัด/baseline
     *
     * @param metrics ตัวชี้วัด/baseline
     */
    public void setMetrics(List<Metric> metrics) {
        this.metrics = metrics == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(metrics);
    }

    /**
     * อ่านค่า: หลักฐานแนบระดับ CAR
     *
     * @return หลักฐานแนบระดับ CAR
     */
    public List<Evidence> getEvidence() {
        return evidence;
    }

    /**
     * กำหนดค่า: หลักฐานแนบระดับ CAR
     *
     * @param evidence หลักฐานแนบระดับ CAR
     */
    public void setEvidence(List<Evidence> evidence) {
        this.evidence = evidence == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(evidence);
    }

    /**
     * อ่านค่า: รอบวิเคราะห์ทั้งหมด (เก็บประวัติครบ)
     *
     * @return รอบวิเคราะห์ทั้งหมด (เก็บประวัติครบ)
     */
    public List<AnalysisRound> getRounds() {
        return rounds;
    }

    /**
     * กำหนดค่า: รอบวิเคราะห์ทั้งหมด (เก็บประวัติครบ)
     *
     * @param rounds รอบวิเคราะห์ทั้งหมด (เก็บประวัติครบ)
     */
    public void setRounds(List<AnalysisRound> rounds) {
        this.rounds = rounds == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(rounds);
    }

    /**
     * อ่านค่า: ผลติดตามการเกิดซ้ำหลังปิด
     *
     * @return ผลติดตามการเกิดซ้ำหลังปิด
     */
    public List<RecurrenceCheck> getRecurrenceChecks() {
        return recurrenceChecks;
    }

    /**
     * กำหนดค่า: ผลติดตามการเกิดซ้ำหลังปิด
     *
     * @param recurrenceChecks ผลติดตามการเกิดซ้ำหลังปิด
     */
    public void setRecurrenceChecks(List<RecurrenceCheck> recurrenceChecks) {
        this.recurrenceChecks = recurrenceChecks == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(recurrenceChecks);
    }

    /**
     * อ่านค่า: ประวัติการย้ายสถานะ
     *
     * @return ประวัติการย้ายสถานะ
     */
    public List<StatusChange> getStatusHistory() {
        return statusHistory;
    }

    /**
     * กำหนดค่า: ประวัติการย้ายสถานะ
     *
     * @param statusHistory ประวัติการย้ายสถานะ
     */
    public void setStatusHistory(List<StatusChange> statusHistory) {
        this.statusHistory = statusHistory == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(statusHistory);
    }

    /**
     * อ่านค่า: ประวัติการ Reopen
     *
     * @return ประวัติการ Reopen
     */
    public List<ReopenRecord> getReopenHistory() {
        return reopenHistory;
    }

    /**
     * กำหนดค่า: ประวัติการ Reopen
     *
     * @param reopenHistory ประวัติการ Reopen
     */
    public void setReopenHistory(List<ReopenRecord> reopenHistory) {
        this.reopenHistory = reopenHistory == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(reopenHistory);
    }

    /**
     * อ่านค่า: บทเรียนที่ได้
     *
     * @return บทเรียนที่ได้
     */
    public String getLessonsLearned() {
        return lessonsLearned;
    }

    /**
     * กำหนดค่า: บทเรียนที่ได้
     *
     * @param lessonsLearned บทเรียนที่ได้
     */
    public void setLessonsLearned(String lessonsLearned) {
        this.lessonsLearned = lessonsLearned;
    }

    /**
     * อ่านค่า: รายการต้นทุน
     *
     * @return รายการต้นทุน
     */
    public List<CostItem> getCostItems() {
        return costItems;
    }

    /**
     * กำหนดค่า: รายการต้นทุน
     *
     * @param costItems รายการต้นทุน
     */
    public void setCostItems(List<CostItem> costItems) {
        this.costItems = costItems == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(costItems);
    }

    /**
     * คืนรอบวิเคราะห์ปัจจุบัน (รอบล่าสุด).
     *
     * @return รอบวิเคราะห์ล่าสุด
     * @throws IllegalStateException ถ้ายังไม่มีรอบวิเคราะห์
     */
    public AnalysisRound currentRound() {
        // Step 1: CAR ทุกใบต้องมีรอบที่ 1 ตั้งแต่สร้าง
        if (rounds.isEmpty()) {
            throw new IllegalStateException("CAR ไม่มีรอบวิเคราะห์");
        }
        // Step 2: รอบล่าสุดคือรอบปัจจุบัน
        return rounds.get(rounds.size() - 1);
    }

    /**
     * สถานะที่ใช้ตัดสินกติกา: ถ้า On Hold ให้ใช้สถานะก่อนหน้า.
     *
     * @return สถานะที่มีผลทางธุรกิจ
     */
    public CarStatus effectiveStatus() {
        return status == CarStatus.ON_HOLD && previousStatus != null ? previousStatus : status;
    }

    /**
     * หามาตรการจากรหัสในทุกรอบ.
     *
     * @param actionId รหัสมาตรการ
     * @return มาตรการ (ถ้าพบ)
     */
    public java.util.Optional<CorrectiveAction> findAction(String actionId) {
        // Step 1: ไล่ทุกรอบเพราะมาตรการเก่าอาจถูกอ้างอิงจากต้นทุน/ประวัติ
        return rounds.stream().flatMap(r -> r.getActions().stream())
                .filter(a -> a.getId().equals(actionId)).findFirst();
    }

    /**
     * หาสาเหตุจากรหัสในทุกรอบ.
     *
     * @param causeId รหัสสาเหตุ
     * @return สาเหตุ (ถ้าพบ)
     */
    public java.util.Optional<Cause> findCause(String causeId) {
        return rounds.stream().flatMap(r -> r.getCauses().stream())
                .filter(c -> c.getId().equals(causeId)).findFirst();
    }
}
