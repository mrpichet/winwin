package com.example.car.api.controller;

import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.api.web.CarResponder;
import com.example.car.application.service.CarWorkflowService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST API ของมาตรการแก้ไข (Actions) และการวัดประสิทธิผล (Effectiveness Checks).
 */
@RestController
@RequestMapping("/api/v1/cars/{id}")
public class ActionController {

    private final CarWorkflowService workflow;
    private final CarResponder responder;

    /**
     * สร้าง controller.
     *
     * @param workflow  บริการแก้ไข
     * @param responder ตัวสร้างคำตอบ
     */
    public ActionController(CarWorkflowService workflow, CarResponder responder) {
        this.workflow = workflow;
        this.responder = responder;
    }

    /**
     * เพิ่มมาตรการ.
     *
     * @param id   id ของ CAR
     * @param body ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/actions")
    public Responses.CarDetailResponse create(@PathVariable String id, @Valid @RequestBody Requests.ActionBody body) {
        // Step 1: actionId ว่าง = สร้างใหม่
        return responder.of(workflow.saveAction(id, body.version(), null, body.toCommand()));
    }

    /**
     * แก้ไขมาตรการ.
     *
     * @param id       id ของ CAR
     * @param actionId id มาตรการ
     * @param body     ข้อมูล
     * @return รายละเอียดล่าสุด
     */
    @PutMapping("/actions/{actionId}")
    public Responses.CarDetailResponse update(@PathVariable String id, @PathVariable String actionId,
                                              @Valid @RequestBody Requests.ActionBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.saveAction(id, body.version(), actionId, body.toCommand()));
    }

    /**
     * ลบมาตรการ.
     *
     * @param id       id ของ CAR
     * @param actionId id มาตรการ
     * @param version  เวอร์ชันล่าสุด
     * @return รายละเอียดล่าสุด
     */
    @DeleteMapping("/actions/{actionId}")
    public Responses.CarDetailResponse delete(@PathVariable String id, @PathVariable String actionId,
                                              @RequestParam long version) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.deleteAction(id, version, actionId));
    }

    /**
     * อัปเดตความคืบหน้า (IN_PROGRESS หรือ DONE).
     *
     * @param id       id ของ CAR
     * @param actionId id มาตรการ
     * @param body     สถานะ
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/actions/{actionId}/progress")
    public Responses.CarDetailResponse progress(@PathVariable String id, @PathVariable String actionId,
                                                @Valid @RequestBody Requests.ProgressBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.updateActionProgress(id, body.version(), actionId, body.status()));
    }

    /**
     * ส่งแผนมาตรการกลับไปแก้ไข.
     *
     * @param id   id ของ CAR
     * @param body ความเห็น
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/action-plan/return")
    public Responses.CarDetailResponse returnPlan(@PathVariable String id,
                                                  @Valid @RequestBody Requests.CommentBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.returnActionPlan(id, body.version(), body.comment()));
    }

    /**
     * บันทึกผลวัดประสิทธิผลของมาตรการ.
     *
     * @param id       id ของ CAR
     * @param actionId id มาตรการ
     * @param body     ผลวัด
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/actions/{actionId}/effectiveness-checks")
    public Responses.CarDetailResponse recordEffectiveness(@PathVariable String id, @PathVariable String actionId,
                                                           @Valid @RequestBody Requests.EffectivenessBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.recordEffectiveness(id, body.version(), actionId, body.toCommand()));
    }

    /**
     * ทบทวนผลวัดประสิทธิผล (PASS/FAIL) โดยผู้ทบทวน.
     *
     * @param id      id ของ CAR
     * @param checkId id ผลวัด
     * @param body    ผลการทบทวน
     * @return รายละเอียดล่าสุด
     */
    @PostMapping("/effectiveness-checks/{checkId}/review")
    public Responses.CarDetailResponse reviewEffectiveness(@PathVariable String id, @PathVariable String checkId,
                                                           @Valid @RequestBody Requests.ReviewEffectivenessBody body) {
        // Step 1: ส่งให้ workflow service
        return responder.of(workflow.reviewEffectiveness(id, body.version(), checkId, body.verdict(),
                body.comment()));
    }
}
