package com.example.car.domain.model;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * มาตรการแก้ไข/ป้องกัน ต้องผูกกับสาเหตุที่ยืนยันแล้ว มี owner, due date และเกณฑ์ KPI (กติกาข้อ 3–5).
 */
public final class CorrectiveAction {

    /** รหัส */
    private String id;
    /** สาเหตุที่ยืนยันแล้วที่มาตรการนี้แก้ */
    private String causeId;
    /** ชื่อมาตรการ */
    private String title;
    /** รายละเอียด */
    private String description;
    /** ผู้รับผิดชอบ */
    private String ownerId;
    /** วันครบกำหนด */
    private LocalDate dueDate;
    /** สถานะ */
    private ActionStatus status = ActionStatus.PLANNED;
    /** เกณฑ์ผ่าน/ไม่ผ่านของ KPI */
    private KpiCriteria kpi;
    /** ทำเป็นมาตรฐานเมื่อผ่าน (Standardize) */
    private boolean standardize;
    /** เวลาสร้าง */
    private OffsetDateTime createdAt;
    /** ผู้อนุมัติมาตรการ */
    private String approvedBy;
    /** เวลาอนุมัติ */
    private OffsetDateTime approvedAt;
    /** เวลาเริ่ม */
    private OffsetDateTime startedAt;
    /** เวลาดำเนินการเสร็จ */
    private OffsetDateTime completedAt;
    /** ผลตรวจประสิทธิผลทุกครั้ง */
    private List<EffectivenessCheck> checks = new ArrayList<>();

    /**
     * สร้างอ็อบเจกต์ว่าง (ใช้โดยตัวแปลง JSON และโค้ดที่สร้างทีละฟิลด์).
     */
    public CorrectiveAction() {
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
     * อ่านค่า: สาเหตุที่ยืนยันแล้วที่มาตรการนี้แก้
     *
     * @return สาเหตุที่ยืนยันแล้วที่มาตรการนี้แก้
     */
    public String getCauseId() {
        return causeId;
    }

    /**
     * กำหนดค่า: สาเหตุที่ยืนยันแล้วที่มาตรการนี้แก้
     *
     * @param causeId สาเหตุที่ยืนยันแล้วที่มาตรการนี้แก้
     */
    public void setCauseId(String causeId) {
        this.causeId = causeId;
    }

    /**
     * อ่านค่า: ชื่อมาตรการ
     *
     * @return ชื่อมาตรการ
     */
    public String getTitle() {
        return title;
    }

    /**
     * กำหนดค่า: ชื่อมาตรการ
     *
     * @param title ชื่อมาตรการ
     */
    public void setTitle(String title) {
        this.title = title;
    }

    /**
     * อ่านค่า: รายละเอียด
     *
     * @return รายละเอียด
     */
    public String getDescription() {
        return description;
    }

    /**
     * กำหนดค่า: รายละเอียด
     *
     * @param description รายละเอียด
     */
    public void setDescription(String description) {
        this.description = description;
    }

    /**
     * อ่านค่า: ผู้รับผิดชอบ
     *
     * @return ผู้รับผิดชอบ
     */
    public String getOwnerId() {
        return ownerId;
    }

    /**
     * กำหนดค่า: ผู้รับผิดชอบ
     *
     * @param ownerId ผู้รับผิดชอบ
     */
    public void setOwnerId(String ownerId) {
        this.ownerId = ownerId;
    }

    /**
     * อ่านค่า: วันครบกำหนด
     *
     * @return วันครบกำหนด
     */
    public LocalDate getDueDate() {
        return dueDate;
    }

    /**
     * กำหนดค่า: วันครบกำหนด
     *
     * @param dueDate วันครบกำหนด
     */
    public void setDueDate(LocalDate dueDate) {
        this.dueDate = dueDate;
    }

    /**
     * อ่านค่า: สถานะ
     *
     * @return สถานะ
     */
    public ActionStatus getStatus() {
        return status;
    }

    /**
     * กำหนดค่า: สถานะ
     *
     * @param status สถานะ
     */
    public void setStatus(ActionStatus status) {
        this.status = status;
    }

    /**
     * อ่านค่า: เกณฑ์ผ่าน/ไม่ผ่านของ KPI
     *
     * @return เกณฑ์ผ่าน/ไม่ผ่านของ KPI
     */
    public KpiCriteria getKpi() {
        return kpi;
    }

    /**
     * กำหนดค่า: เกณฑ์ผ่าน/ไม่ผ่านของ KPI
     *
     * @param kpi เกณฑ์ผ่าน/ไม่ผ่านของ KPI
     */
    public void setKpi(KpiCriteria kpi) {
        this.kpi = kpi;
    }

    /**
     * อ่านค่า: ทำเป็นมาตรฐานเมื่อผ่าน (Standardize)
     *
     * @return ทำเป็นมาตรฐานเมื่อผ่าน (Standardize)
     */
    public boolean isStandardize() {
        return standardize;
    }

    /**
     * กำหนดค่า: ทำเป็นมาตรฐานเมื่อผ่าน (Standardize)
     *
     * @param standardize ทำเป็นมาตรฐานเมื่อผ่าน (Standardize)
     */
    public void setStandardize(boolean standardize) {
        this.standardize = standardize;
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
     * อ่านค่า: ผู้อนุมัติมาตรการ
     *
     * @return ผู้อนุมัติมาตรการ
     */
    public String getApprovedBy() {
        return approvedBy;
    }

    /**
     * กำหนดค่า: ผู้อนุมัติมาตรการ
     *
     * @param approvedBy ผู้อนุมัติมาตรการ
     */
    public void setApprovedBy(String approvedBy) {
        this.approvedBy = approvedBy;
    }

    /**
     * อ่านค่า: เวลาอนุมัติ
     *
     * @return เวลาอนุมัติ
     */
    public OffsetDateTime getApprovedAt() {
        return approvedAt;
    }

    /**
     * กำหนดค่า: เวลาอนุมัติ
     *
     * @param approvedAt เวลาอนุมัติ
     */
    public void setApprovedAt(OffsetDateTime approvedAt) {
        this.approvedAt = approvedAt;
    }

    /**
     * อ่านค่า: เวลาเริ่ม
     *
     * @return เวลาเริ่ม
     */
    public OffsetDateTime getStartedAt() {
        return startedAt;
    }

    /**
     * กำหนดค่า: เวลาเริ่ม
     *
     * @param startedAt เวลาเริ่ม
     */
    public void setStartedAt(OffsetDateTime startedAt) {
        this.startedAt = startedAt;
    }

    /**
     * อ่านค่า: เวลาดำเนินการเสร็จ
     *
     * @return เวลาดำเนินการเสร็จ
     */
    public OffsetDateTime getCompletedAt() {
        return completedAt;
    }

    /**
     * กำหนดค่า: เวลาดำเนินการเสร็จ
     *
     * @param completedAt เวลาดำเนินการเสร็จ
     */
    public void setCompletedAt(OffsetDateTime completedAt) {
        this.completedAt = completedAt;
    }

    /**
     * อ่านค่า: ผลตรวจประสิทธิผลทุกครั้ง
     *
     * @return ผลตรวจประสิทธิผลทุกครั้ง
     */
    public List<EffectivenessCheck> getChecks() {
        return checks;
    }

    /**
     * กำหนดค่า: ผลตรวจประสิทธิผลทุกครั้ง
     *
     * @param checks ผลตรวจประสิทธิผลทุกครั้ง
     */
    public void setChecks(List<EffectivenessCheck> checks) {
        this.checks = checks == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(checks);
    }

    /**
     * คืนผลตรวจประสิทธิผลล่าสุด.
     *
     * @return ผลตรวจล่าสุด (ถ้ามี)
     */
    public java.util.Optional<EffectivenessCheck> latestCheck() {
        return checks.isEmpty() ? java.util.Optional.empty() : java.util.Optional.of(checks.get(checks.size() - 1));
    }
}
