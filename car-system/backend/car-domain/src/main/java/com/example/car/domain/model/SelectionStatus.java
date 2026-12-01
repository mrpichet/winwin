package com.example.car.domain.model;

/**
 * สถานะการอนุมัติการคัดเลือกปัญหา (ProblemSelection).
 */
public enum SelectionStatus {
    PENDING("รออนุมัติ"),
    APPROVED("อนุมัติแล้ว"),
    CHANGED_AFTER_APPROVAL("ข้อมูลเปลี่ยนหลังอนุมัติ ต้องอนุมัติใหม่");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    SelectionStatus(String thaiLabel) {
        this.thaiLabel = thaiLabel;
    }

    /**
     * คืนชื่อภาษาไทย.
     *
     * @return ชื่อภาษาไทย
     */
    public String thaiLabel() {
        return thaiLabel;
    }
}
