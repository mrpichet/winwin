package com.example.car.application.query;

import com.example.car.application.query.Views.*;
import com.example.car.application.support.Csv;
import com.example.car.domain.calc.CostSummary;
import com.example.car.domain.error.DomainValidationException;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.EffectivenessCheck;
import com.example.car.domain.model.Evidence;
import com.example.car.domain.model.StatusChange;
import com.example.car.domain.rules.RuleContext;

import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * สร้างรายงาน CSV ที่ backend (ป้องกัน formula injection ผ่าน {@link Csv#cell(Object)}).
 * ไฟล์ขึ้นต้นด้วย UTF-8 BOM เพื่อให้ Excel แสดงภาษาไทยถูกต้อง.
 */
public class ReportService {

    /** ชนิดรายงานที่รองรับ */
    public static final List<String> TYPES = List.of("cars", "actions", "overdue", "on-hold", "causes", "effectiveness", "costs", "recurring");

    private final CarQueryService query;

    /**
     * สร้าง service.
     *
     * @param query query service
     */
    public ReportService(CarQueryService query) {
        this.query = query;
    }

    /**
     * สร้างรายงาน CSV ตามชนิด.
     *
     * @param type ชนิดรายงาน
     * @return เนื้อหา CSV
     */
    public String export(String type) {
        String t = type == null ? "cars" : type.toLowerCase(Locale.ROOT);
        RuleContext ctx = query.ctx();
        StringBuilder sb = new StringBuilder("﻿");
        // Step 1: เลือกรูปแบบตามชนิด (หัวตารางภาษาไทยพร้อมคำอังกฤษ)
        switch (t) {
            case "cars" -> {
                sb.append(Csv.line("CAR Code", "ชื่อ CAR (CAR Name)", "ระดับ (CAR Level)", "โครงการ", "Organizational Focus", "สถานะ",
                        "เจ้าของ CAR", "ทีม", "กระบวนการ", "ความสำคัญ", "คะแนน priority", "เหตุผลคะแนน", "action ค้าง", "action เกินกำหนด",
                        "เกิดซ้ำ", "รอบวิเคราะห์", "วันที่สร้าง", "วันที่ปิด"));
                for (Car c : query.all()) {
                    CarListItem i = query.toListItem(c, ctx);
                    sb.append(Csv.line(c.getCarCode(), c.getCarName(), c.getCarLevel(), c.getProjectName(), i.focusName(),
                            c.getStatus().thaiLabel(), i.ownerName(), c.getTeam(), c.getProcess(), c.getPriority().thaiLabel(),
                            i.priorityScore(), c.getPriorityScore() == null ? "" : c.getPriorityScore().rationale(), i.openActions(),
                            i.overdueActions(), c.isRecurring() ? "ใช่" : "ไม่", i.roundNo(), c.getCreatedAt(), c.getClosedAt()));
                }
            }
            case "actions", "overdue" -> {
                sb.append(Csv.line("CAR Code", "รอบ", "มาตรการ", "ผู้รับผิดชอบ", "วันครบกำหนด", "สถานะ", "KPI", "เกณฑ์", "ผลตรวจล่าสุด", "แจ้งเตือน"));
                List<ActionAlert> alerts = query.notifications(null);
                for (Car c : query.all()) {
                    for (AnalysisRound r : c.getRounds()) {
                        for (CorrectiveAction a : r.getActions()) {
                            String alert = alerts.stream().filter(x -> x.actionId().equals(a.getId())).map(ActionAlert::message).findFirst().orElse("");
                            if (t.equals("overdue") && !alert.startsWith("เกินกำหนด")) {
                                continue;
                            }
                            sb.append(Csv.line(c.getCarCode(), r.getNumber(), a.getTitle(), ctx.userName(a.getOwnerId()), a.getDueDate(),
                                    a.getStatus().thaiLabel(), a.getKpi() == null ? "" : a.getKpi().metricName(),
                                    a.getKpi() == null ? "" : a.getKpi().comparator() + " " + a.getKpi().target(),
                                    a.latestCheck().map(ch -> ch.verdict().thaiLabel()).orElse(""), alert));
                        }
                    }
                }
            }
            case "on-hold" -> {
                sb.append(Csv.line("CAR Code", "ชื่อ CAR", "สถานะก่อนพัก", "เริ่มพัก", "จำนวนวัน", "เหตุผล", "วันที่คาดว่าจะทบทวน", "เลยวันทบทวน", "ค้างนาน"));
                for (OnHoldItem h : query.onHold()) {
                    sb.append(Csv.line(h.carCode(), h.carName(), h.previousStatus() == null ? "" : h.previousStatus().thaiLabel(), h.since(),
                            h.days(), h.reason(), h.expectedReviewDate(), h.reviewOverdue() ? "ใช่" : "ไม่", h.longHold() ? "ใช่" : "ไม่"));
                }
            }
            case "causes" -> {
                sb.append(Csv.line("CAR Code", "รอบ", "สาเหตุ", "หมวด", "สถานะ", "ผู้วิเคราะห์", "วิธีวิเคราะห์", "จำนวนหลักฐาน", "ความมั่นใจ", "เหตุผลความมั่นใจ", "ผู้ยืนยัน"));
                for (Car c : query.all()) {
                    for (AnalysisRound r : c.getRounds()) {
                        for (Cause x : r.getCauses()) {
                            sb.append(Csv.line(c.getCarCode(), r.getNumber(), x.getDescription(), x.getCategory(), x.getStatus().thaiLabel(),
                                    ctx.userName(x.getAnalystId()), String.join("; ", x.getMethodIds().stream()
                                            .map(m -> ctx.method(m).map(mm -> mm.name()).orElse(m)).toList()),
                                    x.getEvidence().size(), x.getConfidence(), x.getConfidenceRationale(),
                                    x.getConfirmedBy() == null ? "" : ctx.userName(x.getConfirmedBy())));
                        }
                    }
                }
            }
            case "effectiveness" -> {
                sb.append(Csv.line("CAR Code", "รอบ", "มาตรการ", "ค่าก่อน", "เป้าหมาย", "ค่าที่วัดได้", "ขนาดตัวอย่าง", "แหล่งข้อมูล", "ถึงเกณฑ์", "คำตัดสิน", "ผู้ทบทวน", "คำเตือน"));
                for (Car c : query.all()) {
                    for (AnalysisRound r : c.getRounds()) {
                        for (CorrectiveAction a : r.getActions()) {
                            for (EffectivenessCheck ch : a.getChecks()) {
                                sb.append(Csv.line(c.getCarCode(), r.getNumber(), a.getTitle(), a.getKpi() == null ? "" : a.getKpi().baseline(),
                                        a.getKpi() == null ? "" : a.getKpi().target(), ch.measuredValue(), ch.sampleSize(), ch.dataSource(),
                                        ch.meetsCriteria() ? "ใช่" : "ไม่", ch.verdict().thaiLabel(),
                                        ch.reviewedBy() == null ? "" : ctx.userName(ch.reviewedBy()), String.join("; ", ch.warnings())));
                            }
                        }
                    }
                }
            }
            case "costs" -> {
                sb.append(Csv.line("CAR Code", "ชื่อ CAR", "COPQ (บาท)", "ต้นทุนมาตรการ (บาท)", "ผลประโยชน์สุทธิ (บาท)", "อัตราส่วน COPQ ÷ ต้นทุนมาตรการ", "สูตร"));
                for (CostView v : query.costs()) {
                    CostSummary s = v.summary();
                    sb.append(Csv.line(v.carCode(), v.carName(), s.copq(), s.actionCost(), s.netBenefit(), s.benefitRatio(), CostSummary.FORMULA));
                }
            }
            case "recurring" -> {
                Dashboard d = query.dashboard();
                sb.append(Csv.line("ประเภท", "หมวด", "จำนวน CAR"));
                d.recurringProblems().forEach(b -> sb.append(Csv.line("ปัญหาที่เกิดซ้ำ", b.label(), (long) b.value())));
                d.recurringCauses().forEach(b -> sb.append(Csv.line("สาเหตุที่เกิดซ้ำ", b.label(), (long) b.value())));
            }
            default -> throw new DomainValidationException("type", "ชนิดรายงานต้องเป็นหนึ่งใน " + TYPES);
        }
        return sb.toString();
    }

    /**
     * Export หลักฐานของ workflow ต่อ CAR เป็น CSV (ประวัติสถานะ การอนุมัติ หลักฐาน AuditLog).
     *
     * @param carId รหัส CAR
     * @return เนื้อหา CSV
     */
    public String exportWorkflowEvidence(String carId) {
        WorkflowEvidence w = query.workflowEvidence(carId);
        Car c = w.car();
        StringBuilder sb = new StringBuilder("﻿");
        // Step 1: ข้อมูลหลัก
        sb.append(Csv.line("หมวด", "เวลา", "ผู้เกี่ยวข้อง", "รายการ", "รายละเอียด"));
        sb.append(Csv.line("CAR", c.getCreatedAt(), name(w, c.getReporterId()), c.getCarCode() + " " + c.getCarName(),
                "สถานะปัจจุบัน: " + c.getStatus().thaiLabel()));
        // Step 2: ประวัติสถานะ
        for (StatusChange h : c.getStatusHistory()) {
            sb.append(Csv.line("ประวัติสถานะ", h.at(), name(w, h.actorId()), h.from().thaiLabel() + " → " + h.to().thaiLabel(),
                    Objects.toString(h.reason(), "") + " (รอบ " + h.roundNo() + ")"));
        }
        // Step 3: การอนุมัติ
        for (ApprovalRecord a : w.approvals()) {
            sb.append(Csv.line("การอนุมัติ", a.at(), a.byName(), a.type() + ": " + a.decision(),
                    Objects.toString(a.detail(), "") + (a.warnings().isEmpty() ? "" : " | คำเตือน: " + String.join("; ", a.warnings()))));
        }
        // Step 4: หลักฐานและวิธีวิเคราะห์
        for (Evidence e : c.getEvidence()) {
            sb.append(Csv.line("หลักฐาน (CAR)", e.addedAt(), name(w, e.addedBy()), e.title(), Objects.toString(e.url(), "")));
        }
        for (AnalysisRound r : c.getRounds()) {
            for (Cause x : r.getCauses()) {
                for (Evidence e : x.getEvidence()) {
                    sb.append(Csv.line("หลักฐาน (สาเหตุ รอบ " + r.getNumber() + ")", e.addedAt(), name(w, e.addedBy()), e.title(),
                            x.getDescription() + " " + Objects.toString(e.url(), "")));
                }
            }
        }
        sb.append(Csv.line("วิธีวิเคราะห์ที่ใช้", "", "", String.join("; ", w.methodsUsed()), ""));
        // Step 5: AuditLog
        for (AuditEntry a : w.audit()) {
            sb.append(Csv.line("AuditLog", a.at(), a.actorName() + " [" + a.channel() + "]", a.action(), a.detail()));
        }
        return sb.toString();
    }

    /**
     * ชื่อผู้ใช้จากรหัส.
     *
     * @param w  หลักฐาน workflow
     * @param id รหัสผู้ใช้
     * @return ชื่อ
     */
    private static String name(WorkflowEvidence w, String id) {
        return id == null ? "" : w.userNames().getOrDefault(id, id);
    }
}
