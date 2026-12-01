package com.example.car.api.controller;

import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.api.web.CarResponder;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.domain.calc.ParetoResult;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ของแท็บ "คัดเลือกปัญหา (Select Problem)": Problem Collection, Problem Candidates, Pareto, Problem Selection.
 */
@RestController
@RequestMapping("/api/v1/cars/{id}")
public class ProblemController {

    private final CarWorkflowService workflow;
    private final CarResponder responder;

    /**
     * สร้าง controller.
     *
     * @param workflow  บริการแก้ไข
     * @param responder ตัวสร้างคำตอบ
     */
    public ProblemController(CarWorkflowService workflow, CarResponder responder) {
        this.workflow = workflow;
        this.responder = responder;
    }

    /**
     * บันทึกข้อมูลการรวบรวมปัญหา.
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/problem-collection")
    public Responses.CarDetailResponse problemCollection(@PathVariable String id,
                                                         @Valid @RequestBody Requests.ProblemCollectionBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.updateProblemCollection(id, body.version(), body.problemCollection()));
    }

    /**
     * เพิ่มปัญหาที่เสนอ.
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/problem-candidates")
    public Responses.CarDetailResponse addCandidate(@PathVariable String id,
                                                    @Valid @RequestBody Requests.CandidateBody body) {
        // Step 1: candidateId ว่าง = สร้างใหม่
        return responder.of(workflow.saveCandidate(id, body.version(), null, body.toCommand()));
    }

    /**
     * แก้ไขปัญหาที่เสนอ.
     *
     * @param id          id ของ CAR
     * @param candidateId id ของปัญหา
     * @param body        ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/problem-candidates/{candidateId}")
    public Responses.CarDetailResponse updateCandidate(@PathVariable String id, @PathVariable String candidateId,
                                                       @Valid @RequestBody Requests.CandidateBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.saveCandidate(id, body.version(), candidateId, body.toCommand()));
    }

    /**
     * ลบปัญหาที่เสนอ.
     *
     * @param id          id ของ CAR
     * @param candidateId id ของปัญหา
     * @param version     เวอร์ชันล่าสุด
     * @return รายละเอียดล่าสุด
     */
    @DeleteMapping("/problem-candidates/{candidateId}")
    public Responses.CarDetailResponse deleteCandidate(@PathVariable String id, @PathVariable String candidateId,
                                                       @RequestParam long version) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.deleteCandidate(id, version, candidateId));
    }

    /**
     * นำเข้าปัญหาจาก CSV (category,frequency,weight,description,source).
     *
     * @param id   id ของ CAR
     * @param body เนื้อหา CSV
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/problem-candidates/import")
    public Responses.CarDetailResponse importCandidates(@PathVariable String id,
                                                        @Valid @RequestBody Requests.CandidateImportBody body) {
        // Step 1: ส่งให้ workflow service (ตรวจขนาด/จำนวนแถว/ความถูกต้องในชั้น application)
        return responder.of(workflow.importCandidates(id, body.version(), body.csv(), body.replace()));
    }

    /**
     * ผล Pareto ของรอบปัจจุบัน.
     *
     * @param id id ของ CAR
     * @return ผล Pareto
     */
    @GetMapping("/pareto")
    public ParetoResult pareto(@PathVariable String id) {
        // Step 1: ใช้ค่าที่คำนวณใน detail view
        return responder.detail(id).pareto();
    }

    /**
     * การคัดเลือกปัญหาของรอบปัจจุบัน พร้อมคำเตือนและร่างสรุป.
     *
     * @param id id ของ CAR
     * @return ข้อมูลการคัดเลือก
     */
    @GetMapping("/problem-selection")
    public SelectionView selection(@PathVariable String id) {
        // Step 1: อ่าน detail แล้วดึงส่วนที่เกี่ยวกับการคัดเลือก
        Responses.CarDetailResponse d = responder.detail(id);
        Responses.RoundDto round = d.car().rounds().stream()
                .filter(r -> r.number() == d.car().currentRound()).findFirst().orElse(null);
        var history = round == null ? List.<com.example.car.domain.model.ProblemSelection>of() : round.selectionHistory();
        return new SelectionView(d.car().version(), history.isEmpty() ? null : history.getLast(), history,
                d.selectionWarnings(), d.draftSummary(), d.candidatesEditable());
    }

    /**
     * บันทึกการคัดเลือกปัญหา (ถ้าฉบับล่าสุดอนุมัติแล้วจะสร้าง revision ใหม่).
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/problem-selection")
    public Responses.CarDetailResponse saveSelection(@PathVariable String id,
                                                     @Valid @RequestBody Requests.SelectionBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.saveSelection(id, body.version(),
                new com.example.car.application.command.Commands.SelectionInput(body.selectedCandidateIds(),
                        body.decisionSummary(), body.rationale())));
    }

    /**
     * อนุมัติการคัดเลือกปัญหา (ผู้อนุมัติตามระดับ CAR).
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/problem-selection/approve")
    public Responses.CarDetailResponse approveSelection(@PathVariable String id,
                                                        @Valid @RequestBody Requests.ApproveSelectionBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.approveSelection(id, body.version(), body.approvedDate()));
    }

    /**
     * ส่งการคัดเลือกกลับไปแก้ไข.
     *
     * @param id   id ของ CAR
     * @param body ความเห็น
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/problem-selection/return")
    public Responses.CarDetailResponse returnSelection(@PathVariable String id,
                                                       @Valid @RequestBody Requests.CommentBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.returnSelection(id, body.version(), body.comment()));
    }

    /**
     * ข้อมูลการคัดเลือกปัญหา.
     *
     * @param carVersion         เวอร์ชัน CAR
     * @param latest             ฉบับล่าสุด
     * @param history            ทุกฉบับ
     * @param warnings           คำเตือน
     * @param draftSummary       ร่างสรุป
     * @param candidatesEditable แก้รายการปัญหาได้หรือไม่
     */
    public record SelectionView(long carVersion, com.example.car.domain.model.ProblemSelection latest,
                                List<com.example.car.domain.model.ProblemSelection> history, List<String> warnings,
                                String draftSummary, com.example.car.domain.rules.RuleResult candidatesEditable) {
    }
}
