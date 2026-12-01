package com.example.car.api.controller;

import com.example.car.api.dto.DtoMapper;
import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.api.web.CarResponder;
import com.example.car.api.web.CsvResponses;
import com.example.car.application.query.CarQueryService;
import com.example.car.application.query.ReportService;
import com.example.car.application.query.Views;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.application.support.Page;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.CarLevel;
import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Priority;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ของ CAR: รายการ, สร้าง, ข้อมูลทั่วไป, การเปลี่ยนสถานะ, หลักฐาน, ตัวชี้วัด, บทเรียน, ต้นทุน, การติดตามหลังปิด.
 * <p>Controller ไม่มีตรรกะธุรกิจ — ส่งต่อให้ {@link CarWorkflowService} (แก้ไข) หรือ {@link CarQueryService} (อ่าน).</p>
 */
@RestController
@RequestMapping("/api/v1/cars")
public class CarController {

    private final CarWorkflowService workflow;
    private final CarQueryService query;
    private final ReportService reports;
    private final CarResponder responder;

    /**
     * สร้าง controller.
     *
     * @param workflow  บริการแก้ไข
     * @param query     บริการอ่าน
     * @param reports   บริการรายงาน
     * @param responder ตัวสร้างคำตอบ
     */
    public CarController(CarWorkflowService workflow, CarQueryService query, ReportService reports,
                         CarResponder responder) {
        this.workflow = workflow;
        this.query = query;
        this.reports = reports;
        this.responder = responder;
    }

    /**
     * ค้นหารายการ CAR แบบแบ่งหน้าฝั่ง server.
     *
     * @param q           คำค้น (รหัส/ชื่อ/รายละเอียด)
     * @param status      สถานะ
     * @param team        ทีม
     * @param priority    ความสำคัญ
     * @param ownerId     ผู้รับผิดชอบ
     * @param overdue     เฉพาะที่เกินกำหนด
     * @param carLevel    ระดับ CAR
     * @param projectCode โครงการ
     * @param focusId     Organizational Focus
     * @param process     กระบวนการ
     * @param sort        การเรียง (เช่น -updatedAt, carCode)
     * @param page        หน้า (เริ่ม 0)
     * @param size        จำนวนต่อหน้า (สูงสุด 100)
     * @return หน้าผลลัพธ์
     */
    @GetMapping
    public Page<Views.CarListItem> list(@RequestParam(required = false) String q,
                                        @RequestParam(required = false) CarStatus status,
                                        @RequestParam(required = false) String team,
                                        @RequestParam(required = false) Priority priority,
                                        @RequestParam(required = false) String ownerId,
                                        @RequestParam(required = false) Boolean overdue,
                                        @RequestParam(required = false) CarLevel carLevel,
                                        @RequestParam(required = false) String projectCode,
                                        @RequestParam(required = false) String focusId,
                                        @RequestParam(required = false) String process,
                                        @RequestParam(required = false) String sort,
                                        @RequestParam(defaultValue = "0") int page,
                                        @RequestParam(defaultValue = "20") int size) {
        // Step 1: รวมพารามิเตอร์เป็น query object แล้วส่งให้ query service
        return query.list(new Views.CarListQuery(q, status, team, priority, ownerId, overdue, carLevel, projectCode,
                focusId, process, sort, page, size));
    }

    /**
     * สร้าง CAR ใหม่ (สถานะร่าง).
     *
     * @param body ข้อมูล
     * @return รายละเอียด CAR
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Responses.CarDetailResponse create(@Valid @RequestBody Requests.CreateCarBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.createCar(body.toCommand()));
    }

    /**
     * ค้นหา CAR ที่อาจซ้ำ (ใช้ระหว่างกรอกฟอร์ม).
     *
     * @param name        ชื่อ
     * @param description รายละเอียด
     * @param excludeId   id ที่ไม่นับ (กรณีแก้ไข)
     * @return รายการที่คล้าย
     */
    @GetMapping("/duplicates")
    public List<Views.DuplicateCandidate> duplicates(@RequestParam(required = false) String name,
                                                     @RequestParam(required = false) String description,
                                                     @RequestParam(required = false) String excludeId) {
        // Step 1: ส่งให้ query service
        return query.duplicates(name, description, excludeId);
    }

    /**
     * อ่านรายละเอียด CAR.
     *
     * @param id id ของ CAR
     * @return รายละเอียด
     */
    @GetMapping("/{id}")
    public Responses.CarDetailResponse get(@PathVariable String id) {
        // Step 1: อ่านและแปลง
        return responder.detail(id);
    }

    /**
     * แก้ไขข้อมูลทั่วไป.
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/{id}")
    public Responses.CarDetailResponse update(@PathVariable String id, @Valid @RequestBody Requests.UpdateCarBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.updateInfo(id, body.version(), body.toCommand()));
    }

    /**
     * ตัวเลือกการเปลี่ยนสถานะพร้อมเหตุผลที่ทำไม่ได้ (blockers).
     *
     * @param id id ของ CAR
     * @return ตัวเลือก
     */
    @GetMapping("/{id}/transitions")
    public List<Views.TransitionOption> transitions(@PathVariable String id) {
        // Step 1: ส่งให้ query service
        return query.transitions(id);
    }

    /**
     * เปลี่ยนสถานะ (ผ่าน Rules Engine).
     *
     * @param id   id ของ CAR
     * @param body คำขอ
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{id}/transitions")
    public Responses.CarDetailResponse transition(@PathVariable String id,
                                                  @Valid @RequestBody Requests.TransitionBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.transition(id, body.version(), body.toCommand()));
    }

    /**
     * เปิดรอบวิเคราะห์ใหม่ (ระหว่าง Analyzing).
     *
     * @param id   id ของ CAR
     * @param body คำขอ
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{id}/rounds")
    public Responses.CarDetailResponse newRound(@PathVariable String id, @Valid @RequestBody Requests.NewRoundBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.openNewRound(id, body.version(),
                new com.example.car.application.command.Commands.NewRound(body.reason(), body.reselectProblems())));
    }

    /**
     * เพิ่มหลักฐานระดับ CAR.
     *
     * @param id   id ของ CAR
     * @param body หลักฐาน
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{id}/evidence")
    public Responses.CarDetailResponse addEvidence(@PathVariable String id,
                                                   @Valid @RequestBody Requests.AddEvidenceBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.addEvidence(id, body.version(), body.evidence().toCommand()));
    }

    /**
     * ลบหลักฐานระดับ CAR.
     *
     * @param id         id ของ CAR
     * @param evidenceId id หลักฐาน
     * @param version    เวอร์ชันล่าสุด
     * @return รายละเอียดล่าสุด
     */
    @DeleteMapping("/{id}/evidence/{evidenceId}")
    public Responses.CarDetailResponse removeEvidence(@PathVariable String id, @PathVariable String evidenceId,
                                                      @RequestParam long version) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.removeEvidence(id, version, evidenceId));
    }

    /**
     * เพิ่มตัวชี้วัด.
     *
     * @param id   id ของ CAR
     * @param body ตัวชี้วัด
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{id}/metrics")
    public Responses.CarDetailResponse addMetric(@PathVariable String id, @Valid @RequestBody Requests.MetricBody body) {
        // Step 1: metricId ว่าง = สร้างใหม่
        return responder.of(workflow.saveMetric(id, body.version(), null, body.toCommand()));
    }

    /**
     * แก้ไขตัวชี้วัด.
     *
     * @param id       id ของ CAR
     * @param metricId id ตัวชี้วัด
     * @param body     ตัวชี้วัด
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/{id}/metrics/{metricId}")
    public Responses.CarDetailResponse updateMetric(@PathVariable String id, @PathVariable String metricId,
                                                    @Valid @RequestBody Requests.MetricBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.saveMetric(id, body.version(), metricId, body.toCommand()));
    }

    /**
     * ลบตัวชี้วัด.
     *
     * @param id       id ของ CAR
     * @param metricId id ตัวชี้วัด
     * @param version  เวอร์ชันล่าสุด
     * @return รายละเอียดล่าสุด
     */
    @DeleteMapping("/{id}/metrics/{metricId}")
    public Responses.CarDetailResponse deleteMetric(@PathVariable String id, @PathVariable String metricId,
                                                    @RequestParam long version) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.deleteMetric(id, version, metricId));
    }

    /**
     * บันทึกบทเรียนที่ได้รับ.
     *
     * @param id   id ของ CAR
     * @param body ข้อความ
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/{id}/lessons")
    public Responses.CarDetailResponse lessons(@PathVariable String id, @Valid @RequestBody Requests.LessonsBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.updateLessons(id, body.version(), body.lessons()));
    }

    /**
     * บันทึกรายการต้นทุนทั้งหมด (แทนที่ชุดเดิม).
     *
     * @param id   id ของ CAR
     * @param body รายการ
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/{id}/costs")
    public Responses.CarDetailResponse costs(@PathVariable String id, @Valid @RequestBody Requests.CostsBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.updateCosts(id, body.version(), body.items()));
    }

    /**
     * บันทึกผลตรวจการเกิดซ้ำ (ทำได้แม้ CAR ปิดแล้ว).
     *
     * @param id   id ของ CAR
     * @param body ผลตรวจ
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{id}/recurrence-checks")
    public Responses.CarDetailResponse recurrence(@PathVariable String id,
                                                  @Valid @RequestBody Requests.RecurrenceBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.recordRecurrence(id, body.version(), body.toCommand()));
    }

    /**
     * Audit log ของ CAR.
     *
     * @param id id ของ CAR
     * @return รายการ
     */
    @GetMapping("/{id}/audit")
    public List<AuditEntry> audit(@PathVariable String id) {
        // Step 1: ส่งให้ query service
        return query.audit(id);
    }

    /**
     * หลักฐานการทำงานตาม workflow.
     *
     * @param id id ของ CAR
     * @return หลักฐาน
     */
    @GetMapping("/{id}/workflow-evidence")
    public Responses.WorkflowEvidenceResponse workflowEvidence(@PathVariable String id) {
        // Step 1: อ่านและแปลง
        return DtoMapper.toDto(query.workflowEvidence(id));
    }

    /**
     * ส่งออกหลักฐาน workflow เป็น CSV.
     *
     * @param id id ของ CAR
     * @return ไฟล์ CSV
     */
    @GetMapping("/{id}/workflow-evidence/export")
    public ResponseEntity<byte[]> exportWorkflowEvidence(@PathVariable String id) {
        // Step 1: สร้าง CSV และตั้งชื่อไฟล์ตาม id
        return CsvResponses.attachment(reports.exportWorkflowEvidence(id), "workflow-evidence-" + safe(id) + ".csv");
    }

    /**
     * ทำให้ชื่อไฟล์ปลอดภัย (ตัวอักษร ตัวเลข ขีด เท่านั้น).
     *
     * @param s ข้อความ
     * @return ข้อความที่ปลอดภัย
     */
    private static String safe(String s) {
        // Step 1: แทนอักขระอื่นด้วย _
        return s.replaceAll("[^A-Za-z0-9-]", "_");
    }
}
