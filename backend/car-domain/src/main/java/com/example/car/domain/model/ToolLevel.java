package com.example.car.domain.model;

/**
 * ระดับการรองรับเครื่องมือของวิธีวิเคราะห์ในระบบ.
 */
public enum ToolLevel {
    BUILT_IN_TOOL("เครื่องมือในระบบ"),
    CLASSIFICATION_FORM("ฟอร์มจัดประเภทพร้อมสรุปอัตโนมัติ"),
    EXTERNAL_RESULT("บันทึกผลจากเครื่องมือภายนอก"),
    TEMPLATE("เทมเพลตระดมความคิด");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    ToolLevel(String thaiLabel) {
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
