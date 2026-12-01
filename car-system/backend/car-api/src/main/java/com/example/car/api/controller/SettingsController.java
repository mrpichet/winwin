package com.example.car.api.controller;

import com.example.car.api.dto.DtoMapper;
import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.application.service.SettingsService;
import com.example.car.domain.model.OrganizationalFocus;
import com.example.car.domain.model.Project;
import com.example.car.domain.model.User;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ของการตั้งค่าและแคตตาล็อก (ผู้ใช้, โครงการ, Organizational Focus, วิธีวิเคราะห์).
 * <p>การแก้ไขต้องเป็นผู้ดูแลระบบ (ตรวจใน SettingsService) และส่ง version ของการตั้งค่า.</p>
 */
@RestController
@RequestMapping("/api/v1")
public class SettingsController {

    private final SettingsService settings;

    /**
     * สร้าง controller.
     *
     * @param settings บริการการตั้งค่า
     */
    public SettingsController(SettingsService settings) {
        this.settings = settings;
    }

    /**
     * อ่านการตั้งค่าทั้งหมด.
     *
     * @return การตั้งค่า
     */
    @GetMapping("/settings")
    public Responses.SettingsDto get() {
        // Step 1: อ่านและแปลง
        return DtoMapper.toDto(settings.get());
    }

    /**
     * แก้ไขการตั้งค่าทั่วไป (ฟิลด์ที่ไม่ส่งคงค่าเดิม).
     *
     * @param body คำขอ
     * @return การตั้งค่าล่าสุด
     */
    @PutMapping("/settings")
    public Responses.SettingsDto update(@Valid @RequestBody Requests.SettingsBody body) {
        // Step 1: ให้ service ตรวจสิทธิ์/ความถูกต้องแล้วบันทึก
        return DtoMapper.toDto(settings.update(body.version(), "SETTINGS_UPDATED", "แก้ไขการตั้งค่าทั่วไป",
                s -> DtoMapper.apply(body, s)));
    }

    /**
     * เพิ่ม/แก้ไขผู้ใช้.
     *
     * @param body ผู้ใช้
     * @return การตั้งค่าล่าสุด
     */
    @PutMapping("/settings/users")
    public Responses.SettingsDto saveUser(@Valid @RequestBody Requests.UserBody body) {
        // Step 1: ส่งให้ service
        return DtoMapper.toDto(settings.saveUser(body.version(), body.user()));
    }

    /**
     * เพิ่ม/แก้ไขโครงการ.
     *
     * @param body โครงการ
     * @return การตั้งค่าล่าสุด
     */
    @PutMapping("/settings/projects")
    public Responses.SettingsDto saveProject(@Valid @RequestBody Requests.ProjectBody body) {
        // Step 1: ส่งให้ service
        return DtoMapper.toDto(settings.saveProject(body.version(), body.project()));
    }

    /**
     * เพิ่ม/แก้ไข Organizational Focus.
     *
     * @param body รายการ
     * @return การตั้งค่าล่าสุด
     */
    @PutMapping("/settings/organizational-focus")
    public Responses.SettingsDto saveFocus(@Valid @RequestBody Requests.FocusBody body) {
        // Step 1: ส่งให้ service
        return DtoMapper.toDto(settings.saveFocus(body.version(), body.focus()));
    }

    /**
     * เพิ่ม/แก้ไขวิธีวิเคราะห์ในแคตตาล็อก.
     *
     * @param body วิธีวิเคราะห์
     * @return การตั้งค่าล่าสุด
     */
    @PutMapping("/settings/analysis-methods")
    public Responses.SettingsDto saveMethod(@Valid @RequestBody Requests.MethodBody body) {
        // Step 1: ส่งให้ service
        return DtoMapper.toDto(settings.saveMethod(body.version(), body.method()));
    }

    /**
     * แคตตาล็อก Organizational Focus.
     *
     * @param activeOnly เฉพาะที่เปิดใช้
     * @return รายการ
     */
    @GetMapping("/catalog/organizational-focus")
    public List<OrganizationalFocus> focus(@RequestParam(defaultValue = "true") boolean activeOnly) {
        // Step 1: กรองตามสถานะ
        return settings.get().getOrganizationalFocus().stream().filter(f -> !activeOnly || f.active()).toList();
    }

    /**
     * รายการโครงการ.
     *
     * @param activeOnly เฉพาะที่เปิดใช้
     * @return รายการ
     */
    @GetMapping("/projects")
    public List<Project> projects(@RequestParam(defaultValue = "true") boolean activeOnly) {
        // Step 1: กรองตามสถานะ
        return settings.get().getProjects().stream().filter(p -> !activeOnly || p.active()).toList();
    }

    /**
     * รายชื่อผู้ใช้ (ไม่มีรหัสผ่าน).
     *
     * @param activeOnly เฉพาะที่เปิดใช้
     * @return รายการ
     */
    @GetMapping("/users")
    public List<User> users(@RequestParam(defaultValue = "true") boolean activeOnly) {
        // Step 1: กรองตามสถานะ
        return settings.get().getUsers().stream().filter(u -> !activeOnly || u.active()).toList();
    }
}
