package com.example.car.api.controller;

import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.api.web.CarResponder;
import com.example.car.application.service.CarWorkflowService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST API ของสาเหตุ (Causes): บันทึก แนบหลักฐาน ขอยืนยัน ยืนยัน ส่งคืน.
 */
@RestController
@RequestMapping("/api/v1/cars/{id}/causes")
public class CauseController {

    private final CarWorkflowService workflow;
    private final CarResponder responder;

    /**
     * สร้าง controller.
     *
     * @param workflow  บริการแก้ไข
     * @param responder ตัวสร้างคำตอบ
     */
    public CauseController(CarWorkflowService workflow, CarResponder responder) {
        this.workflow = workflow;
        this.responder = responder;
    }

    /**
     * เพิ่มสาเหตุ (สมมติฐาน).
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PostMapping
    public Responses.CarDetailResponse create(@PathVariable String id, @Valid @RequestBody Requests.CauseBody body) {
        // Step 1: causeId ว่าง = สร้างใหม่
        return responder.of(workflow.saveCause(id, body.version(), null, body.toCommand()));
    }

    /**
     * แก้ไขสาเหตุ.
     *
     * @param id      id ของ CAR
     * @param causeId id สาเหตุ
     * @param body    ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/{causeId}")
    public Responses.CarDetailResponse update(@PathVariable String id, @PathVariable String causeId,
                                              @Valid @RequestBody Requests.CauseBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.saveCause(id, body.version(), causeId, body.toCommand()));
    }

    /**
     * แนบหลักฐานให้สาเหตุ.
     *
     * @param id      id ของ CAR
     * @param causeId id สาเหตุ
     * @param body    หลักฐาน
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{causeId}/evidence")
    public Responses.CarDetailResponse addEvidence(@PathVariable String id, @PathVariable String causeId,
                                                   @Valid @RequestBody Requests.AddEvidenceBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.addCauseEvidence(id, body.version(), causeId, body.evidence().toCommand()));
    }

    /**
     * ขอให้ผู้ทบทวนยืนยันสาเหตุ.
     *
     * @param id      id ของ CAR
     * @param causeId id สาเหตุ
     * @param body    เวอร์ชัน
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{causeId}/request-confirmation")
    public Responses.CarDetailResponse requestConfirmation(@PathVariable String id, @PathVariable String causeId,
                                                           @Valid @RequestBody Requests.CommentBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.requestCauseConfirmation(id, body.version(), causeId));
    }

    /**
     * ยืนยันสาเหตุ (ผู้ทบทวนเท่านั้น).
     *
     * @param id      id ของ CAR
     * @param causeId id สาเหตุ
     * @param body    ความเห็น
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{causeId}/confirm")
    public Responses.CarDetailResponse confirm(@PathVariable String id, @PathVariable String causeId,
                                               @Valid @RequestBody Requests.CommentBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.confirmCause(id, body.version(), causeId, body.comment()));
    }

    /**
     * ส่งสาเหตุกลับเป็นสมมติฐาน หรือตัดออก.
     *
     * @param id      id ของ CAR
     * @param causeId id สาเหตุ
     * @param body    ความเห็นและตัวเลือกตัดออก
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/{causeId}/return")
    public Responses.CarDetailResponse returnCause(@PathVariable String id, @PathVariable String causeId,
                                                   @Valid @RequestBody Requests.ReturnCauseBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.returnCause(id, body.version(), causeId, body.comment(), body.exclude()));
    }
}
