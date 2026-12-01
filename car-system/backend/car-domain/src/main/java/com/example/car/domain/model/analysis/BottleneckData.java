package com.example.car.domain.model.analysis;

import java.util.List;

/**
 * ข้อมูล Bottleneck Analysis (ไม่จำลองกระบวนการ).
 *
 * @param steps ขั้นตอนของกระบวนการ
 */
public record BottleneckData(List<BottleneckStep> steps) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param steps ขั้นตอน
     */
    public BottleneckData {
        steps = steps == null ? List.of() : List.copyOf(steps);
    }

    /**
     * ขั้นตอนหนึ่งของกระบวนการ.
     *
     * @param name              ชื่อขั้นตอน
     * @param avgProcessMinutes เวลาทำงานเฉลี่ย (นาที)
     * @param avgWaitMinutes    เวลารอเฉลี่ย (นาที)
     * @param queueLength       จำนวนงานในคิว
     */
    public record BottleneckStep(String name, double avgProcessMinutes, double avgWaitMinutes, int queueLength) {

        /**
         * เวลารวมของขั้นตอน.
         *
         * @return เวลาทำงาน + เวลารอ
         */
        public double totalMinutes() {
            return avgProcessMinutes + avgWaitMinutes;
        }
    }
}
