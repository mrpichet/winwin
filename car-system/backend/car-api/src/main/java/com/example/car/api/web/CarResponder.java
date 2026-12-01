package com.example.car.api.web;

import com.example.car.api.dto.DtoMapper;
import com.example.car.api.dto.Responses;
import com.example.car.application.query.CarQueryService;
import com.example.car.application.support.MutationResult;
import org.springframework.stereotype.Component;

/**
 * สร้างคำตอบมาตรฐานหลังแก้ไข CAR: รายละเอียดล่าสุด (รวม version ใหม่และ transitions) พร้อมคำเตือน.
 */
@Component
public class CarResponder {

    private final CarQueryService query;

    /**
     * สร้าง helper.
     *
     * @param query บริการอ่านข้อมูล
     */
    public CarResponder(CarQueryService query) {
        this.query = query;
    }

    /**
     * แปลงผลการแก้ไขเป็นรายละเอียด CAR.
     *
     * @param result ผลการแก้ไข
     * @return CarDetailResponse
     */
    public Responses.CarDetailResponse of(MutationResult result) {
        // Step 1: อ่านรายละเอียดล่าสุดหลังบันทึก แล้วแนบคำเตือนจากการแก้ไข
        return DtoMapper.toDto(query.detail(result.car().getId()), DtoMapper.warnings(result));
    }

    /**
     * อ่านรายละเอียด CAR โดยไม่มีคำเตือน.
     *
     * @param carId id ของ CAR
     * @return CarDetailResponse
     */
    public Responses.CarDetailResponse detail(String carId) {
        // Step 1: อ่านและแปลง
        return DtoMapper.toDto(query.detail(carId), java.util.List.of());
    }
}
