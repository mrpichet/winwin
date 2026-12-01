package com.example.car.domain.model.analysis;

/**
 * ผลวิเคราะห์ทางสถิติขั้นสูงจากเครื่องมือภายนอก (Excel/Minitab/Python) เช่น ANOVA, control chart.
 *
 * @param methodName    ชื่อวิธี
 * @param tool          เครื่องมือที่ใช้
 * @param sampleSize    ขนาดตัวอย่าง
 * @param period        ช่วงเวลาข้อมูล
 * @param hypothesis    สมมติฐาน
 * @param resultSummary สรุปผล
 * @param pValue        p-value (ถ้ามี)
 * @param ciLow         ขอบล่างช่วงความเชื่อมั่น (ถ้ามี)
 * @param ciHigh        ขอบบนช่วงความเชื่อมั่น (ถ้ามี)
 * @param correlational เป็นผลแบบ correlation หรือไม่ (ต้องแสดงคำเตือนว่ายังไม่ยืนยันเหตุและผล)
 * @param evidenceUrl   ลิงก์ไฟล์ผล
 */
public record ExternalResultData(String methodName, String tool, int sampleSize, String period, String hypothesis,
                                 String resultSummary, Double pValue, Double ciLow, Double ciHigh,
                                 boolean correlational, String evidenceUrl) implements AnalysisData {
}
