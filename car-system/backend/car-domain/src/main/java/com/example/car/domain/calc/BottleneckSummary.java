package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.BottleneckData;

import java.util.Comparator;
import java.util.List;

/**
 * สรุป Bottleneck อย่างง่าย: ขั้นตอนที่ช้าที่สุด (เวลาทำงาน + เวลารอ) และคิวยาวที่สุด.
 *
 * @param slowestStep        ชื่อขั้นตอนที่ช้าที่สุด
 * @param slowestMinutes     เวลารวมของขั้นตอนที่ช้าที่สุด
 * @param longestQueueStep   ชื่อขั้นตอนที่คิวยาวที่สุด
 * @param longestQueue       ความยาวคิว
 * @param totalLeadMinutes   เวลารวมทั้งกระบวนการ
 * @param waitRatioPercent   สัดส่วนเวลารอต่อเวลารวม (%)
 */
public record BottleneckSummary(String slowestStep, double slowestMinutes, String longestQueueStep,
                                int longestQueue, double totalLeadMinutes, double waitRatioPercent) {

    /**
     * วิเคราะห์ขั้นตอนทั้งหมด.
     *
     * @param steps ขั้นตอน
     * @return ผลสรุป หรือ null ถ้าไม่มีขั้นตอน
     */
    public static BottleneckSummary of(List<BottleneckData.BottleneckStep> steps) {
        // Step 1: ไม่มีข้อมูลให้คืน null
        if (steps.isEmpty()) {
            return null;
        }
        // Step 2: หาขั้นตอนที่ช้าที่สุดและคิวยาวที่สุด
        var slowest = steps.stream().max(Comparator.comparingDouble(BottleneckData.BottleneckStep::totalMinutes)).orElseThrow();
        var queue = steps.stream().max(Comparator.comparingInt(BottleneckData.BottleneckStep::queueLength)).orElseThrow();
        // Step 3: คำนวณเวลารวมและสัดส่วนเวลารอ
        double total = steps.stream().mapToDouble(BottleneckData.BottleneckStep::totalMinutes).sum();
        double wait = steps.stream().mapToDouble(BottleneckData.BottleneckStep::avgWaitMinutes).sum();
        double ratio = total == 0 ? 0 : Math.round(wait / total * 10000.0) / 100.0;
        return new BottleneckSummary(slowest.name(), slowest.totalMinutes(), queue.name(), queue.queueLength(), total, ratio);
    }
}
