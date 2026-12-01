package com.example.car.api.controller;

import com.example.car.api.config.CarProperties;
import com.example.car.api.dto.Requests;
import com.example.car.api.dto.Responses;
import com.example.car.api.security.SessionCurrentUserService;
import com.example.car.application.service.SettingsService;
import com.example.car.domain.error.DomainValidationException;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.User;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.time.OffsetDateTime;

/**
 * REST API ของ session: อ่านสถานะ และเลือก "ทำงานในนามของ".
 * <p>GET /session ยังทำหน้าที่ออก cookie XSRF-TOKEN ให้ SPA ก่อนเรียกคำขอแก้ไขข้อมูล.</p>
 */
@RestController
@RequestMapping("/api/v1/session")
public class SessionController {

    private final SessionCurrentUserService currentUser;
    private final SettingsService settings;
    private final CarProperties props;
    private final Clock clock;

    /**
     * สร้าง controller.
     *
     * @param currentUser บริการผู้กระทำจาก session
     * @param settings    บริการการตั้งค่า
     * @param props       ค่าตั้งระบบ
     * @param clock       นาฬิกา
     */
    public SessionController(SessionCurrentUserService currentUser, SettingsService settings, CarProperties props,
                             Clock clock) {
        this.currentUser = currentUser;
        this.settings = settings;
        this.props = props;
        this.clock = clock;
    }

    /**
     * อ่านสถานะ session (และออก CSRF cookie).
     *
     * @param csrf token ของ request (การอ่านค่าทำให้ cookie ถูกเขียน)
     * @return สถานะ session
     */
    @GetMapping
    public Responses.SessionResponse get(CsrfToken csrf) {
        // Step 1: แตะ token เพื่อให้ CookieCsrfTokenRepository เขียน cookie XSRF-TOKEN
        if (csrf != null) {
            csrf.getToken();
        }
        // Step 2: ตอบสถานะ
        return response();
    }

    /**
     * ตั้งผู้กระทำ ("ทำงานในนามของ").
     *
     * @param body    id ผู้ใช้
     * @param request คำขอ HTTP
     * @return สถานะ session ใหม่
     */
    @PutMapping("/actor")
    public Responses.SessionResponse setActor(@Valid @RequestBody Requests.ActorBody body,
                                              HttpServletRequest request) {
        // Step 1: ตรวจว่าผู้ใช้มีอยู่และยังใช้งาน
        User user = currentUser.setActor(request, body.userId())
                .orElseThrow(() -> new DomainValidationException("userId", "ไม่พบผู้ใช้หรือผู้ใช้ถูกปิดใช้งาน"));
        // Step 2: ตอบสถานะพร้อมผู้กระทำใหม่
        return new Responses.SessionResponse(user, activeUsers(settings.get()), settings.get().getYearFormat(),
                props.timezone(), OffsetDateTime.now(clock));
    }

    /**
     * ล้างผู้กระทำ.
     *
     * @param request คำขอ HTTP
     * @return 204
     */
    @DeleteMapping("/actor")
    public ResponseEntity<Void> clearActor(HttpServletRequest request) {
        // Step 1: ลบออกจาก session
        currentUser.clearActor(request);
        return ResponseEntity.noContent().build();
    }

    /**
     * สร้างคำตอบสถานะ session.
     *
     * @return สถานะ
     */
    private Responses.SessionResponse response() {
        // Step 1: รวมผู้กระทำ ผู้ใช้ และค่าตั้งการแสดงผล
        Settings s = settings.get();
        return new Responses.SessionResponse(currentUser.currentUser().orElse(null), activeUsers(s),
                s.getYearFormat(), props.timezone(), OffsetDateTime.now(clock));
    }

    /**
     * ผู้ใช้ที่ยังใช้งาน.
     *
     * @param s การตั้งค่า
     * @return รายการ
     */
    private static java.util.List<User> activeUsers(Settings s) {
        // Step 1: กรองผู้ใช้ที่ active
        return s.getUsers().stream().filter(User::active).toList();
    }
}
