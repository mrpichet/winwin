package com.example.car.api.controller;

import com.example.car.api.dto.Requests;
import com.example.car.api.web.CarResponder;
import com.example.car.api.dto.Responses;
import com.example.car.application.port.CurrentUserService;
import com.example.car.application.query.CarQueryService;
import com.example.car.application.query.Views;
import com.example.car.application.service.CarWorkflowService;
import com.example.car.domain.model.User;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ภาพรวม: Dashboard, รออนุมัติ, งานของฉัน, การแจ้งเตือน, บทเรียน, ต้นทุน, CAR ที่พักอยู่.
 */
@RestController
@RequestMapping("/api/v1")
public class OverviewController {

    private final CarQueryService query;
    private final CarWorkflowService workflow;
    private final CurrentUserService currentUser;
    private final CarResponder responder;

    /**
     * สร้าง controller.
     *
     * @param query       บริการอ่าน
     * @param workflow    บริการแก้ไข
     * @param currentUser ผู้กระทำปัจจุบัน
     * @param responder   ตัวสร้างคำตอบ
     */
    public OverviewController(CarQueryService query, CarWorkflowService workflow, CurrentUserService currentUser,
                              CarResponder responder) {
        this.query = query;
        this.workflow = workflow;
        this.currentUser = currentUser;
        this.responder = responder;
    }

    /**
     * ข้อมูล Dashboard.
     *
     * @return Dashboard
     */
    @GetMapping("/dashboard")
    public Views.Dashboard dashboard() {
        // Step 1: ส่งให้ query service
        return query.dashboard();
    }

    /**
     * รายการรออนุมัติทั้งหมด พร้อมผลตรวจกฎสำหรับผู้กระทำปัจจุบัน.
     *
     * @return รายการ
     */
    @GetMapping("/approvals")
    public List<Views.ApprovalItem> approvals() {
        // Step 1: ส่งให้ query service
        return query.approvals();
    }

    /**
     * ตัดสินใจรายการรออนุมัติ.
     *
     * @param body การตัดสินใจ
     * @return รายละเอียด CAR ล่าสุด
     */
    @PostMapping("/approvals/decisions")
    public Responses.CarDetailResponse decide(@Valid @RequestBody Requests.DecisionBody body) {
        // Step 1: ส่งให้ workflow service (ตรวจบทบาทและกฎภายใน)
        return responder.of(workflow.decide(body.toCommand()));
    }

    /**
     * งานของผู้กระทำปัจจุบัน (มาตรการที่รับผิดชอบ).
     *
     * @return รายการ (ว่างถ้ายังไม่เลือกผู้ใช้)
     */
    @GetMapping("/my-actions")
    public List<Views.MyActionItem> myActions() {
        // Step 1: ใช้ผู้กระทำจาก session
        return currentUser.currentUser().map(User::id).map(query::myActions).orElse(List.of());
    }

    /**
     * การแจ้งเตือนของผู้กระทำปัจจุบัน (ใกล้/เกินกำหนด).
     *
     * @param all true = ทุกคน
     * @return รายการ
     */
    @GetMapping("/notifications")
    public List<Views.ActionAlert> notifications(@RequestParam(defaultValue = "false") boolean all) {
        // Step 1: เลือกผู้ใช้ (null = ทุกคน)
        String userId = all ? null : currentUser.currentUser().map(User::id).orElse(null);
        return query.notifications(userId);
    }

    /**
     * บทเรียนจาก CAR ที่ปิดแล้ว.
     *
     * @param q คำค้น
     * @return รายการ
     */
    @GetMapping("/lessons")
    public List<Views.LessonItem> lessons(@RequestParam(required = false) String q) {
        // Step 1: ส่งให้ query service
        return query.lessons(q);
    }

    /**
     * ต้นทุนของทุก CAR.
     *
     * @return รายการ
     */
    @GetMapping("/costs")
    public List<Views.CostView> costs() {
        // Step 1: ส่งให้ query service
        return query.costs();
    }

    /**
     * CAR ที่พักอยู่.
     *
     * @return รายการ
     */
    @GetMapping("/on-hold")
    public List<Views.OnHoldItem> onHold() {
        // Step 1: ส่งให้ query service
        return query.onHold();
    }
}
