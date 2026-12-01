package com.example.car.application.service;

import com.example.car.domain.calc.BottleneckSummary;
import com.example.car.domain.calc.FmeaCalculator;
import com.example.car.domain.calc.FmeaRow;
import com.example.car.domain.calc.OdcSummary;
import com.example.car.domain.calc.ParetoCalculator;
import com.example.car.domain.calc.ParetoResult;
import com.example.car.domain.calc.StatisticsService;
import com.example.car.domain.calc.StatisticsWarnings;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.StatTestKind;
import com.example.car.domain.model.analysis.AnalysisArtifact;
import com.example.car.domain.model.analysis.BottleneckData;
import com.example.car.domain.model.analysis.ExternalResultData;
import com.example.car.domain.model.analysis.FishboneData;
import com.example.car.domain.model.analysis.FiveWhysData;
import com.example.car.domain.model.analysis.FmeaData;
import com.example.car.domain.model.analysis.FmeaItem;
import com.example.car.domain.model.analysis.OdcData;
import com.example.car.domain.model.analysis.ParetoData;
import com.example.car.domain.model.analysis.ParetoInput;
import com.example.car.domain.model.analysis.StatisticsData;

import java.util.ArrayList;
import java.util.List;

/**
 * Catalog ของวิธีวิเคราะห์และการคำนวณผลของแต่ละเครื่องมือ (Pareto, FMEA, ODC, Bottleneck, สถิติ).
 * ผลคำนวณทั้งหมดทำที่ backend; ค่าที่ frontend คำนวณสด (เช่น RPN) ใช้แสดงผลเท่านั้น.
 */
public class AnalysisMethodService {

    private final StatisticsService statistics;
    private final SettingsService settings;

    /**
     * สร้าง service.
     *
     * @param statistics บริการสถิติ (ห่อ Apache Commons Math)
     * @param settings   บริการการตั้งค่า
     */
    public AnalysisMethodService(StatisticsService statistics, SettingsService settings) {
        this.statistics = statistics;
        this.settings = settings;
    }

    /**
     * คืนรายการวิธีวิเคราะห์.
     *
     * @param activeOnly เฉพาะที่ใช้งานอยู่
     * @return รายการวิธี
     */
    public List<AnalysisMethod> list(boolean activeOnly) {
        return settings.get().getAnalysisMethods().stream().filter(m -> !activeOnly || m.active()).toList();
    }

    /**
     * ผลวิเคราะห์พร้อมผลคำนวณ.
     *
     * @param artifact ข้อมูลที่บันทึก
     * @param result   ผลคำนวณ (ชนิดขึ้นกับเครื่องมือ) หรือ null
     * @param warnings คำเตือน
     */
    public record AnalysisView(AnalysisArtifact artifact, Object result, List<String> warnings) {
    }

    /**
     * ผล FMEA พร้อมเกณฑ์ที่ใช้.
     *
     * @param rows              แถวที่คำนวณแล้ว
     * @param highSeverityLevel Severity ที่ถือว่าสูง
     * @param rpnThreshold      RPN ที่ถือว่าสูง
     */
    public record FmeaResult(List<FmeaRow> rows, int highSeverityLevel, int rpnThreshold) {
    }

    /**
     * ผลสถิติที่คำนวณในระบบ.
     *
     * @param kind        ชนิด
     * @param before      สถิติชุดแรก
     * @param after       สถิติชุดที่สอง (ถ้ามี)
     * @param tTest       ผล t-test (ถ้ามี)
     * @param correlation ผลสหสัมพันธ์ (ถ้ามี)
     */
    public record StatisticsOutcome(StatTestKind kind, StatisticsService.Descriptive before,
                                    StatisticsService.Descriptive after, StatisticsService.TTestResult tTest,
                                    StatisticsService.CorrelationResult correlation) {
    }

    /**
     * คำนวณผลของผลวิเคราะห์หนึ่งชิ้น.
     *
     * @param art ผลวิเคราะห์
     * @param s   การตั้งค่า
     * @return ผลวิเคราะห์พร้อมผลคำนวณและคำเตือน
     */
    public AnalysisView evaluate(AnalysisArtifact art, Settings s) {
        List<String> w = new ArrayList<>();
        // Step 1: คำนวณตามชนิดข้อมูล (sealed interface + pattern matching ครอบคลุมครบทุกชนิด)
        Object result = switch (art.data()) {
            case ParetoData p -> pareto(p.items());
            case FmeaData f -> fmea(f.items(), s);
            case FishboneData ignored -> {
                w.add("Fishbone เป็นวิธีระดมความคิด ใช้หาสมมติฐาน ไม่นับเป็นหลักฐานยืนยันสาเหตุ");
                yield null;
            }
            case FiveWhysData ignored -> {
                w.add("5 Whys เป็นวิธีระดมความคิด ใช้หาสมมติฐาน ไม่นับเป็นหลักฐานยืนยันสาเหตุ");
                yield null;
            }
            case OdcData o -> OdcSummary.of(o.records());
            case BottleneckData b -> BottleneckSummary.of(b.steps());
            case StatisticsData st -> {
                w.addAll(StatisticsWarnings.of(st, s.getMinSampleSizeWarning()));
                yield statistics(st);
            }
            case ExternalResultData e -> {
                w.addAll(externalWarnings(e, s.getMinSampleSizeWarning()));
                yield null;
            }
        };
        return new AnalysisView(art, result, w);
    }

    /**
     * คำนวณ Pareto.
     *
     * @param items ข้อมูลนำเข้า
     * @return ผล Pareto
     */
    public ParetoResult pareto(List<ParetoInput> items) {
        return ParetoCalculator.compute(items);
    }

    /**
     * คำนวณ FMEA ตามเกณฑ์ในการตั้งค่า.
     *
     * @param items รายการ FMEA
     * @param s     การตั้งค่า
     * @return ผล FMEA
     */
    public FmeaResult fmea(List<FmeaItem> items, Settings s) {
        return new FmeaResult(FmeaCalculator.compute(items, s.getFmeaHighSeverity(), s.getFmeaRpnThreshold()),
                s.getFmeaHighSeverity(), s.getFmeaRpnThreshold());
    }

    /**
     * คำนวณสถิติตามชนิด.
     *
     * @param st ข้อมูลนำเข้า
     * @return ผลสถิติ
     */
    public StatisticsOutcome statistics(StatisticsData st) {
        double cl = st.confidenceLevel() <= 0 ? 0.95 : st.confidenceLevel();
        // Step 1: เลือกการคำนวณตามชนิด
        return switch (st.kind()) {
            case DESCRIPTIVE -> new StatisticsOutcome(st.kind(), statistics.describe(st.before(), cl), null, null, null);
            case TWO_SAMPLE_T, PAIRED_T -> {
                var t = statistics.compare(st.before(), st.after(), st.kind() == StatTestKind.PAIRED_T, cl);
                yield new StatisticsOutcome(st.kind(), t.before(), t.after(), t, null);
            }
            case CORRELATION -> new StatisticsOutcome(st.kind(), statistics.describe(st.before(), cl),
                    statistics.describe(st.after(), cl), null, statistics.correlate(st.before(), st.after()));
        };
    }

    /**
     * คำเตือนของผลวิเคราะห์จากเครื่องมือภายนอก (กติกาข้อ 12).
     *
     * @param e         ผลภายนอก
     * @param minSample ขนาดตัวอย่างขั้นต่ำที่แนะนำ
     * @return คำเตือน
     */
    static List<String> externalWarnings(ExternalResultData e, int minSample) {
        List<String> w = new ArrayList<>();
        // Step 1: ตัวอย่างน้อย
        if (e.sampleSize() < minSample) {
            w.add("ขนาดตัวอย่าง (n=" + e.sampleSize() + ") น้อยกว่า " + minSample + " ผลอาจไม่น่าเชื่อถือ");
        }
        // Step 2: ต้องมีช่วงความเชื่อมั่น ไม่ใช่แค่ p-value
        if (e.pValue() != null && (e.ciLow() == null || e.ciHigh() == null)) {
            w.add("มีแต่ p-value ควรบันทึกช่วงความเชื่อมั่นด้วย");
        }
        // Step 3: correlation
        if (e.correlational()) {
            w.add(StatisticsWarnings.CORRELATION_WARNING);
        }
        w.add(StatisticsWarnings.NOT_APPROVAL);
        return w;
    }
}
