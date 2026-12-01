package com.example.car.api.controller;

import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.api.web.CarResponder;
import com.example.car.application.service.AnalysisMethodService;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.application.service.SettingsService;
import com.example.car.domain.calc.ParetoResult;
import com.example.car.domain.calc.StatisticsWarnings;
import com.example.car.domain.model.AnalysisMethod;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ของวิธีวิเคราะห์: แคตตาล็อก, ผลวิเคราะห์ที่บันทึกใน CAR และเครื่องคำนวณ Pareto/FMEA/สถิติแบบไม่บันทึก.
 */
@RestController
public class AnalysisController {

    private final CarWorkflowService workflow;
    private final AnalysisMethodService analysis;
    private final SettingsService settings;
    private final CarResponder responder;

    /**
     * สร้าง controller.
     *
     * @param workflow  บริการแก้ไข
     * @param analysis  บริการวิธีวิเคราะห์
     * @param settings  บริการการตั้งค่า
     * @param responder ตัวสร้างคำตอบ
     */
    public AnalysisController(CarWorkflowService workflow, AnalysisMethodService analysis, SettingsService settings,
                              CarResponder responder) {
        this.workflow = workflow;
        this.analysis = analysis;
        this.settings = settings;
        this.responder = responder;
    }

    /**
     * แคตตาล็อกวิธีวิเคราะห์.
     *
     * @param activeOnly เฉพาะที่เปิดใช้
     * @return รายการ
     */
    @GetMapping("/api/v1/analysis-methods")
    public List<AnalysisMethod> methods(@RequestParam(defaultValue = "true") boolean activeOnly) {
        // Step 1: ส่งให้ service
        return analysis.list(activeOnly);
    }

    /**
     * บันทึกผลวิเคราะห์ใหม่ในรอบปัจจุบัน.
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/api/v1/cars/{id}/analyses")
    public Responses.CarDetailResponse create(@PathVariable String id, @Valid @RequestBody Requests.AnalysisBody body) {
        // Step 1: analysisId ว่าง = สร้างใหม่
        return responder.of(workflow.saveAnalysis(id, body.version(), null, body.toCommand()));
    }

    /**
     * แก้ไขผลวิเคราะห์.
     *
     * @param id         id ของ CAR
     * @param analysisId id ผลวิเคราะห์
     * @param body       ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/api/v1/cars/{id}/analyses/{analysisId}")
    public Responses.CarDetailResponse update(@PathVariable String id, @PathVariable String analysisId,
                                              @Valid @RequestBody Requests.AnalysisBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.saveAnalysis(id, body.version(), analysisId, body.toCommand()));
    }

    /**
     * ลบผลวิเคราะห์.
     *
     * @param id         id ของ CAR
     * @param analysisId id ผลวิเคราะห์
     * @param version    เวอร์ชันล่าสุด
     * @return รายละเอียดล่าสุด
     */
    @DeleteMapping("/api/v1/cars/{id}/analyses/{analysisId}")
    public Responses.CarDetailResponse delete(@PathVariable String id, @PathVariable String analysisId,
                                              @RequestParam long version) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.deleteAnalysis(id, version, analysisId));
    }

    /**
     * คำนวณ Pareto (ไม่บันทึก) — ใช้แสดงตัวอย่างขณะกรอก.
     *
     * @param body รายการ
     * @return ผล Pareto
     */
    @PostMapping("/api/v1/pareto")
    public ParetoResult pareto(@Valid @RequestBody Requests.ParetoCalcBody body) {
        // Step 1: ส่งให้ service
        return analysis.pareto(body.items());
    }

    /**
     * คำนวณ FMEA/RPN (ไม่บันทึก).
     *
     * @param body รายการ
     * @return ผล FMEA
     */
    @PostMapping("/api/v1/fmea")
    public AnalysisMethodService.FmeaResult fmea(@Valid @RequestBody Requests.FmeaCalcBody body) {
        // Step 1: ใช้เกณฑ์จากการตั้งค่า
        return analysis.fmea(body.items(), settings.get());
    }

    /**
     * คำนวณสถิติ (ไม่บันทึก) พร้อมคำเตือนการตีความ.
     *
     * @param body ข้อมูล
     * @return ผลและคำเตือน
     */
    @PostMapping("/api/v1/statistics")
    public StatisticsResponse statistics(@Valid @RequestBody Requests.StatisticsCalcBody body) {
        // Step 1: คำนวณผล
        AnalysisMethodService.StatisticsOutcome outcome = analysis.statistics(body.data());
        // Step 2: คำเตือน (ขนาดตัวอย่าง, correlation ≠ causation, ผลสถิติไม่ใช่การอนุมัติ)
        List<String> warnings = StatisticsWarnings.of(body.data(), settings.get().getMinSampleSizeWarning());
        return new StatisticsResponse(outcome, warnings);
    }

    /**
     * ผลคำนวณสถิติ.
     *
     * @param outcome  ผล
     * @param warnings คำเตือน
     */
    public record StatisticsResponse(AnalysisMethodService.StatisticsOutcome outcome, List<String> warnings) {
    }
}
