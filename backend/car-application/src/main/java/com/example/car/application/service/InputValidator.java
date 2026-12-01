package com.example.car.application.service;

import com.example.car.application.command.Commands;
import com.example.car.domain.model.ProblemCollection;
import com.example.car.domain.model.analysis.AnalysisData;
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
import com.example.car.domain.rules.DomainLimits;

import java.util.List;

import static com.example.car.domain.rules.DomainLimits.LONG_TEXT;
import static com.example.car.domain.rules.DomainLimits.MAX_ITEMS;
import static com.example.car.domain.rules.DomainLimits.SHORT_TEXT;

/**
 * ตรวจข้อมูลนำเข้าของคำสั่งในชั้น Application/Domain (ชั้นที่สองหลัง Bean Validation ที่ API)
 * เพื่อให้ช่องทางอื่นในอนาคต (เช่น MCP) ได้รับการป้องกันเท่ากัน.
 */
final class InputValidator {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private InputValidator() {
    }

    /**
     * ตรวจคำสั่งสร้าง CAR.
     *
     * @param c คำสั่ง
     */
    static void createCar(Commands.CreateCar c) {
        // Step 1: ตรวจฟิลด์บังคับและความยาว
        DomainLimits.Checker k = DomainLimits.check()
                .fail(c.carLevel() == null, "carLevel", "กรุณาเลือกระดับ CAR (CAR Level)")
                .required("carName", c.carName(), SHORT_TEXT)
                .maxLength("carCode", c.carCode(), 50)
                .maxLength("team", c.team(), SHORT_TEXT)
                .maxLength("process", c.process(), SHORT_TEXT)
                .maxItems("relatedCarIds", c.relatedCarIds(), 20);
        // Step 2: ตรวจ Problem Collection และคะแนน
        problemCollection(k, c.problemCollection());
        priorityScore(k, c.priorityScore());
        k.throwIfInvalid();
    }

    /**
     * ตรวจคำสั่งแก้ไข CAR Information.
     *
     * @param c คำสั่ง
     */
    static void updateCar(Commands.UpdateCarInfo c) {
        DomainLimits.Checker k = DomainLimits.check()
                .fail(c.carLevel() == null, "carLevel", "กรุณาเลือกระดับ CAR (CAR Level)")
                .required("carName", c.carName(), SHORT_TEXT)
                .required("carCode", c.carCode(), 50)
                .maxLength("team", c.team(), SHORT_TEXT)
                .maxLength("process", c.process(), SHORT_TEXT)
                .maxItems("relatedCarIds", c.relatedCarIds(), 20)
                .fail(c.followUpDays() != null && (c.followUpDays() < 1 || c.followUpDays() > 365),
                        "followUpDays", "ช่วงติดตามต้องอยู่ระหว่าง 1 ถึง 365 วัน");
        priorityScore(k, c.priorityScore());
        k.throwIfInvalid();
    }

    /**
     * ตรวจ Problem Collection.
     *
     * @param k  ตัวตรวจ
     * @param pc ข้อมูล
     */
    static void problemCollection(DomainLimits.Checker k, ProblemCollection pc) {
        if (pc == null) {
            return;
        }
        k.maxLength("problemCollection.periodLabel", pc.periodLabel(), SHORT_TEXT)
                .maxLength("problemCollection.dataType", pc.dataType(), 50)
                .maxLength("problemCollection.remark", pc.remark(), LONG_TEXT)
                .maxLength("problemCollection.description", pc.description(), LONG_TEXT)
                .maxLength("problemCollection.baselineRef", pc.baselineRef(), SHORT_TEXT)
                .fail(pc.periodStart() != null && pc.periodEnd() != null && pc.periodEnd().isBefore(pc.periodStart()),
                        "problemCollection.periodEnd", "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม");
    }

    /**
     * ตรวจคะแนน priority (1–5 และต้องมีเหตุผล — กติกาข้อ 8).
     *
     * @param k ตัวตรวจ
     * @param s คะแนน
     */
    static void priorityScore(DomainLimits.Checker k, com.example.car.domain.model.PriorityScore s) {
        if (s == null) {
            return;
        }
        k.range("priorityScore.impact", s.impact(), 1, 5)
                .range("priorityScore.frequency", s.frequency(), 1, 5)
                .range("priorityScore.risk", s.risk(), 1, 5)
                .required("priorityScore.rationale", s.rationale(), LONG_TEXT);
    }

    /**
     * ตรวจหลักฐาน.
     *
     * @param field ชื่อฟิลด์
     * @param e     หลักฐาน
     */
    static void evidence(String field, Commands.EvidenceInput e) {
        DomainLimits.check()
                .required(field + ".title", e.title(), SHORT_TEXT)
                .url(field + ".url", e.url())
                .maxLength(field + ".description", e.description(), LONG_TEXT)
                .throwIfInvalid();
    }

    /**
     * ตรวจตัวเลือกปัญหา.
     *
     * @param field ชื่อฟิลด์
     * @param c     ตัวเลือก
     */
    static void candidate(String field, Commands.CandidateInput c) {
        DomainLimits.check()
                .required(field + ".category", c.category(), SHORT_TEXT)
                .maxLength(field + ".description", c.description(), LONG_TEXT)
                .maxLength(field + ".source", c.source(), LONG_TEXT)
                .fail(c.frequency() < 0, field + ".frequency", "ความถี่ต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป")
                .fail(c.frequency() > 1_000_000, field + ".frequency", "ความถี่มากเกินไป")
                .fail(c.weight() != null && (c.weight() <= 0 || c.weight() > 1000), field + ".weight",
                        "น้ำหนักต้องมากกว่า 0 และไม่เกิน 1000")
                .throwIfInvalid();
    }

    /**
     * ตรวจตัวชี้วัด.
     *
     * @param m ตัวชี้วัด
     */
    static void metric(Commands.MetricInput m) {
        DomainLimits.check()
                .required("name", m.name(), SHORT_TEXT)
                .maxLength("definition", m.definition(), LONG_TEXT)
                .maxLength("unit", m.unit(), 50)
                .maxLength("ppbRef", m.ppbRef(), SHORT_TEXT)
                .maxLength("adjustmentNote", m.adjustmentNote(), LONG_TEXT)
                .maxLength("dataSource", m.dataSource(), SHORT_TEXT)
                .fail(m.usl() != null && m.lsl() != null && m.usl() < m.lsl(), "usl", "USL ต้องไม่น้อยกว่า LSL")
                .throwIfInvalid();
    }

    /**
     * ตรวจสาเหตุ.
     *
     * @param c สาเหตุ
     */
    static void cause(Commands.CauseInput c) {
        DomainLimits.check()
                .required("description", c.description(), LONG_TEXT)
                .maxLength("category", c.category(), SHORT_TEXT)
                .maxItems("methodIds", c.methodIds(), 20)
                .maxItems("analysisIds", c.analysisIds(), 50)
                .fail(c.confidence() != null && (c.confidence() < 1 || c.confidence() > 5), "confidence",
                        "ความมั่นใจต้องอยู่ระหว่าง 1 ถึง 5")
                .maxLength("confidenceRationale", c.confidenceRationale(), LONG_TEXT)
                .throwIfInvalid();
    }

    /**
     * ตรวจมาตรการ.
     *
     * @param a มาตรการ
     */
    static void action(Commands.ActionInput a) {
        DomainLimits.Checker k = DomainLimits.check()
                .required("title", a.title(), SHORT_TEXT)
                .maxLength("description", a.description(), LONG_TEXT);
        if (a.kpi() != null) {
            k.maxLength("kpi.metricName", a.kpi().metricName(), SHORT_TEXT)
                    .maxLength("kpi.definition", a.kpi().definition(), LONG_TEXT)
                    .maxLength("kpi.dataSource", a.kpi().dataSource(), SHORT_TEXT)
                    .fail(a.kpi().minSampleSize() != null && a.kpi().minSampleSize() < 1, "kpi.minSampleSize",
                            "ขนาดตัวอย่างขั้นต่ำต้องมากกว่า 0");
        }
        k.throwIfInvalid();
    }

    /**
     * ตรวจข้อมูลผลวิเคราะห์ตามชนิด (ชนิดข้อมูลต้องตรงกับ kind).
     *
     * @param in ข้อมูลผลวิเคราะห์
     */
    static void analysis(Commands.AnalysisInput in) {
        DomainLimits.Checker k = DomainLimits.check()
                .fail(in.kind() == null, "kind", "กรุณาเลือกชนิดผลวิเคราะห์")
                .required("title", in.title(), SHORT_TEXT)
                .fail(in.data() == null, "data", "ไม่มีข้อมูลผลวิเคราะห์");
        k.throwIfInvalid();
        // Step 1: ชนิดข้อมูลต้องตรงกับ kind และตรวจขอบเขตของแต่ละชนิด (pattern matching for switch)
        AnalysisData d = in.data();
        boolean matches = switch (in.kind()) {
            case PARETO -> d instanceof ParetoData;
            case FMEA -> d instanceof FmeaData;
            case FISHBONE -> d instanceof FishboneData;
            case FIVE_WHYS -> d instanceof FiveWhysData;
            case ODC -> d instanceof OdcData;
            case BOTTLENECK -> d instanceof BottleneckData;
            case STATISTICS -> d instanceof StatisticsData;
            case EXTERNAL -> d instanceof ExternalResultData;
        };
        k.fail(!matches, "data", "ชนิดข้อมูลไม่ตรงกับชนิดผลวิเคราะห์ที่เลือก");
        switch (d) {
            case ParetoData p -> {
                k.maxItems("data.items", p.items(), MAX_ITEMS).fail(p.items().isEmpty(), "data.items", "ต้องมีอย่างน้อย 1 รายการ");
                for (ParetoInput i : p.items()) {
                    k.required("data.items.category", i.category(), SHORT_TEXT)
                            .fail(i.frequency() < 0, "data.items.frequency", "ความถี่ต้องไม่ติดลบ")
                            .fail(i.weight() <= 0, "data.items.weight", "น้ำหนักต้องมากกว่า 0");
                }
            }
            case FmeaData f -> {
                k.maxItems("data.items", f.items(), MAX_ITEMS).fail(f.items().isEmpty(), "data.items", "ต้องมีอย่างน้อย 1 รายการ");
                for (FmeaItem i : f.items()) {
                    k.required("data.items.failureMode", i.failureMode(), SHORT_TEXT)
                            .range("data.items.severity", i.severity(), 1, 10)
                            .range("data.items.occurrence", i.occurrence(), 1, 10)
                            .range("data.items.detection", i.detection(), 1, 10)
                            .maxLength("data.items.severityRationale", i.severityRationale(), LONG_TEXT)
                            .maxLength("data.items.occurrenceRationale", i.occurrenceRationale(), LONG_TEXT)
                            .maxLength("data.items.detectionRationale", i.detectionRationale(), LONG_TEXT);
                }
            }
            case FishboneData f -> {
                k.maxLength("data.problem", f.problem(), LONG_TEXT).maxItems("data.categories", f.categories(), 12);
                f.categories().forEach(c -> k.maxItems("data.categories.causes", c.causes(), 50));
            }
            case FiveWhysData f -> k.maxLength("data.problem", f.problem(), LONG_TEXT)
                    .maxItems("data.whys", f.whys(), 10).maxLength("data.rootCause", f.rootCause(), LONG_TEXT);
            case OdcData o -> k.maxItems("data.records", o.records(), MAX_ITEMS)
                    .fail(o.records().isEmpty(), "data.records", "ต้องมีอย่างน้อย 1 รายการ");
            case BottleneckData b -> {
                k.maxItems("data.steps", b.steps(), 100).fail(b.steps().isEmpty(), "data.steps", "ต้องมีอย่างน้อย 1 ขั้นตอน");
                b.steps().forEach(s -> k.required("data.steps.name", s.name(), SHORT_TEXT)
                        .fail(s.avgProcessMinutes() < 0 || s.avgWaitMinutes() < 0 || s.queueLength() < 0,
                                "data.steps", "เวลาและคิวต้องไม่ติดลบ"));
            }
            case StatisticsData s -> k.fail(s.kind() == null, "data.kind", "กรุณาเลือกชนิดการวิเคราะห์ทางสถิติ")
                    .maxItems("data.before", s.before(), 5000).maxItems("data.after", s.after(), 5000)
                    .fail(s.before().size() < 2, "data.before", "ต้องมีข้อมูลอย่างน้อย 2 ค่า")
                    .fail(s.kind() != null && s.kind() != com.example.car.domain.model.StatTestKind.DESCRIPTIVE
                            && s.after().size() < 2, "data.after", "ต้องมีข้อมูลอย่างน้อย 2 ค่า")
                    .fail(s.confidenceLevel() <= 0.5 || s.confidenceLevel() >= 1, "data.confidenceLevel",
                            "ระดับความเชื่อมั่นต้องอยู่ระหว่าง 0.5 ถึง 1 (เช่น 0.95)")
                    .maxLength("data.metricDefinition", s.metricDefinition(), LONG_TEXT)
                    .maxLength("data.dataSource", s.dataSource(), SHORT_TEXT);
            case ExternalResultData e -> k.required("data.methodName", e.methodName(), SHORT_TEXT)
                    .fail(e.sampleSize() <= 0, "data.sampleSize", "ต้องระบุขนาดตัวอย่าง")
                    .required("data.period", e.period(), SHORT_TEXT)
                    .required("data.resultSummary", e.resultSummary(), LONG_TEXT)
                    .maxLength("data.hypothesis", e.hypothesis(), LONG_TEXT)
                    .url("data.evidenceUrl", e.evidenceUrl());
        }
        k.throwIfInvalid();
    }

    /**
     * ตรวจรายการต้นทุน.
     *
     * @param items รายการ
     */
    static void costs(List<Commands.CostItemInput> items) {
        DomainLimits.Checker k = DomainLimits.check().maxItems("items", items, MAX_ITEMS);
        for (Commands.CostItemInput i : items) {
            k.fail(i.type() == null, "items.type", "กรุณาเลือกประเภทต้นทุน")
                    .required("items.label", i.label(), SHORT_TEXT)
                    .fail(i.quantity() < 0 || i.unitCost() < 0, "items", "ปริมาณและต้นทุนต่อหน่วยต้องไม่ติดลบ");
        }
        k.throwIfInvalid();
    }
}
