package com.example.car.api.controller;

import com.example.car.api.dto.Responses;
import com.example.car.api.web.CsvResponses;
import com.example.car.application.query.ReportService;
import com.example.car.application.service.SettingsService;
import com.example.car.domain.error.DomainValidationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ของรายงาน CSV และการรีเซ็ตข้อมูลตัวอย่าง.
 */
@RestController
@RequestMapping("/api/v1")
public class AdminController {

    private final SettingsService settings;
    private final ReportService reports;

    /**
     * สร้าง controller.
     *
     * @param settings บริการการตั้งค่า
     * @param reports  บริการรายงาน
     */
    public AdminController(SettingsService settings, ReportService reports) {
        this.settings = settings;
        this.reports = reports;
    }

    /**
     * ชนิดรายงานที่ส่งออกได้.
     *
     * @return รายการชนิด
     */
    @GetMapping("/reports/types")
    public List<String> reportTypes() {
        // Step 1: คืนรายการคงที่
        return ReportService.TYPES;
    }

    /**
     * ส่งออกรายงานเป็น CSV (UTF-8 BOM, ป้องกัน CSV injection).
     *
     * @param type ชนิดรายงาน
     * @return ไฟล์ CSV
     */
    @GetMapping("/reports/export")
    public ResponseEntity<byte[]> export(@RequestParam String type) {
        // Step 1: ตรวจชนิดรายงาน
        if (!ReportService.TYPES.contains(type)) {
            throw new DomainValidationException("type", "ชนิดรายงานไม่ถูกต้อง: ใช้ได้ " + ReportService.TYPES);
        }
        // Step 2: สร้างไฟล์
        return CsvResponses.attachment(reports.export(type), "car-report-" + type + ".csv");
    }

    /**
     * รีเซ็ตเป็นข้อมูลตัวอย่าง (สำรองไฟล์ก่อนเสมอ) — หน้าจอต้องยืนยันก่อนเรียก.
     *
     * @return ชื่อไฟล์สำรอง
     */
    @PostMapping("/seed/reset")
    public Responses.ResetResponse reset() {
        // Step 1: ส่งให้ service (ต้องเลือกผู้กระทำก่อน)
        String backup = settings.resetToSeed();
        return new Responses.ResetResponse(backup, "รีเซ็ตเป็นข้อมูลตัวอย่างเรียบร้อย");
    }
}
