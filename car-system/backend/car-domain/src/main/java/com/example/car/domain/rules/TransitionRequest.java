package com.example.car.domain.rules;

import com.example.car.domain.model.CarStatus;
import com.example.car.domain.model.Evidence;

import java.time.LocalDate;
import java.util.List;

/**
 * คำขอย้ายสถานะ.
 *
 * @param target             สถานะปลายทาง
 * @param reason             เหตุผล (บังคับสำหรับ Rejected/On Hold/Reopen/ย้อนกลับ)
 * @param expectedReviewDate วันที่คาดว่าจะกลับมาทบทวน (บังคับสำหรับ On Hold)
 * @param evidence           หลักฐาน (บังคับสำหรับ Reopen)
 */
public record TransitionRequest(CarStatus target, String reason, LocalDate expectedReviewDate,
                                List<Evidence> evidence) {

    /**
     * สร้างคำขอพร้อมทำสำเนารายการ.
     *
     * @param target             ปลายทาง
     * @param reason             เหตุผล
     * @param expectedReviewDate วันที่ทบทวน
     * @param evidence           หลักฐาน
     */
    public TransitionRequest {
        evidence = evidence == null ? List.of() : List.copyOf(evidence);
    }

    /**
     * คำขอที่มีแค่ปลายทาง (ใช้กับการถามว่า "ย้ายได้ไหม" โดยยังไม่กรอกเหตุผล).
     *
     * @param target ปลายทาง
     * @return คำขอ
     */
    public static TransitionRequest to(CarStatus target) {
        return new TransitionRequest(target, null, null, List.of());
    }
}
