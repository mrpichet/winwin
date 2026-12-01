package com.example.car.domain.model;

/**
 * ชนิดผลการวิเคราะห์ที่แนบในรอบวิเคราะห์.
 */
public enum AnalysisKind {
    PARETO("Pareto"),
    FMEA("FMEA"),
    FISHBONE("Fishbone"),
    FIVE_WHYS("5 Whys"),
    ODC("ODC"),
    BOTTLENECK("Bottleneck Analysis"),
    STATISTICS("สถิติพื้นฐาน (คำนวณในระบบ)"),
    EXTERNAL("ผลจากเครื่องมือภายนอก");

    private final String thaiLabel;

    /**
     * สร้างค่าคงที่.
     *
     * @param thaiLabel ชื่อภาษาไทยสำหรับแสดงผลและข้อความ
     */
    AnalysisKind(String thaiLabel) {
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
