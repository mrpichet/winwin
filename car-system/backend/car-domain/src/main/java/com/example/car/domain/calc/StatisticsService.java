package com.example.car.domain.calc;

import java.util.List;

/**
 * บริการคำนวณสถิติ (port) — implementation จริงห่อ Apache Commons Math ไว้ใน car-infrastructure
 * เพื่อให้ domain ไม่ผูกกับไลบรารีภายนอกและทดสอบได้.
 * ผลทางสถิติเป็นหลักฐานประกอบ ไม่แทนการอนุมัติของผู้ทบทวน (กติกาข้อ 12).
 */
public interface StatisticsService {

    /**
     * สถิติเชิงพรรณนาและช่วงความเชื่อมั่นของค่าเฉลี่ย.
     *
     * @param values          ข้อมูล
     * @param confidenceLevel ระดับความเชื่อมั่น (0–1) เช่น 0.95
     * @return ผลสถิติเชิงพรรณนา
     */
    Descriptive describe(List<Double> values, double confidenceLevel);

    /**
     * เปรียบเทียบก่อน–หลังด้วย t-test (Welch สำหรับสองกลุ่มอิสระ หรือ paired).
     *
     * @param before          ข้อมูลก่อน
     * @param after           ข้อมูลหลัง
     * @param paired          true = paired t-test
     * @param confidenceLevel ระดับความเชื่อมั่น
     * @return ผลการทดสอบ พร้อมช่วงความเชื่อมั่นของผลต่าง (หลัง − ก่อน)
     */
    TTestResult compare(List<Double> before, List<Double> after, boolean paired, double confidenceLevel);

    /**
     * สหสัมพันธ์ Pearson และถดถอยเชิงเส้นอย่างง่าย (ไม่ยืนยันเหตุและผล).
     *
     * @param x ตัวแปร X
     * @param y ตัวแปร Y
     * @return ผลสหสัมพันธ์และสมการถดถอย
     */
    CorrelationResult correlate(List<Double> x, List<Double> y);

    /**
     * ผลสถิติเชิงพรรณนา.
     *
     * @param n               ขนาดตัวอย่าง
     * @param mean            ค่าเฉลี่ย
     * @param sd              ส่วนเบี่ยงเบนมาตรฐาน (sample)
     * @param ciLow           ขอบล่างช่วงความเชื่อมั่นของค่าเฉลี่ย
     * @param ciHigh          ขอบบนช่วงความเชื่อมั่นของค่าเฉลี่ย
     * @param confidenceLevel ระดับความเชื่อมั่น
     * @param min             ค่าต่ำสุด
     * @param max             ค่าสูงสุด
     */
    record Descriptive(int n, double mean, double sd, double ciLow, double ciHigh, double confidenceLevel,
                       double min, double max) {
    }

    /**
     * ผล t-test.
     *
     * @param paired          เป็น paired test หรือไม่
     * @param before          สถิติชุดก่อน
     * @param after           สถิติชุดหลัง
     * @param meanDifference  ผลต่างค่าเฉลี่ย (หลัง − ก่อน)
     * @param ciLow           ขอบล่างช่วงความเชื่อมั่นของผลต่าง
     * @param ciHigh          ขอบบนช่วงความเชื่อมั่นของผลต่าง
     * @param tStatistic      ค่า t
     * @param degreesOfFreedom องศาอิสระ
     * @param pValue          p-value สองทาง
     * @param confidenceLevel ระดับความเชื่อมั่น
     */
    record TTestResult(boolean paired, Descriptive before, Descriptive after, double meanDifference, double ciLow,
                       double ciHigh, double tStatistic, double degreesOfFreedom, double pValue,
                       double confidenceLevel) {
    }

    /**
     * ผลสหสัมพันธ์และถดถอยเชิงเส้นอย่างง่าย.
     *
     * @param n         จำนวนคู่
     * @param r         สัมประสิทธิ์สหสัมพันธ์ Pearson
     * @param pValue    p-value ของ r
     * @param slope     ความชัน
     * @param intercept จุดตัดแกน Y
     * @param rSquare   R²
     */
    record CorrelationResult(int n, double r, double pValue, double slope, double intercept, double rSquare) {
    }
}
