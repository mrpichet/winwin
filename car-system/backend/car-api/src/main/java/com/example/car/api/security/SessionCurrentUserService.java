package com.example.car.api.security;

import com.example.car.application.port.CurrentUserService;
import com.example.car.application.port.SettingsRepository;
import com.example.car.domain.model.Channel;
import com.example.car.domain.model.User;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.Optional;

/**
 * ผู้กระทำปัจจุบันจาก HTTP session ("ทำงานในนามของ").
 * <p>ระบบไม่มีการยืนยันตัวตน: ผู้ใช้เลือกชื่อจาก dropdown แล้ว frontend เรียก PUT /api/v1/session/actor.
 * เมื่อเพิ่ม auth จริง ให้เปลี่ยนเฉพาะคลาสนี้ให้อ่านจาก SecurityContext แทน — ชั้นอื่นไม่ต้องแก้.</p>
 */
@Component
public class SessionCurrentUserService implements CurrentUserService {

    /** ชื่อ attribute ใน session ที่เก็บ id ผู้ใช้. */
    public static final String ACTOR_ATTRIBUTE = "car.actorId";
    /** header ที่ frontend ส่งเพื่อระบุว่าเรียกจากหน้าจอ (ใช้บันทึกช่องทางใน audit log). */
    public static final String CHANNEL_HEADER = "X-Client-Channel";

    private final SettingsRepository settings;

    /**
     * สร้าง service.
     *
     * @param settings repository การตั้งค่า (ใช้ค้นรายชื่อผู้ใช้)
     */
    public SessionCurrentUserService(SettingsRepository settings) {
        this.settings = settings;
    }

    /**
     * อ่านผู้ใช้ที่เลือกไว้ใน session.
     *
     * @return ผู้ใช้ (ว่างถ้ายังไม่เลือก ผู้ใช้ถูกปิดใช้งาน หรือไม่ได้อยู่ใน request)
     */
    @Override
    public Optional<User> currentUser() {
        // Step 1: หา session ปัจจุบันโดยไม่สร้างใหม่
        Optional<HttpSession> session = request().map(r -> r.getSession(false));
        // Step 2: อ่าน id แล้วค้นในรายชื่อผู้ใช้ที่ยังใช้งาน
        return session.map(s -> s.getAttribute(ACTOR_ATTRIBUTE))
                .filter(String.class::isInstance)
                .map(String.class::cast)
                .flatMap(this::findActiveUser);
    }

    /**
     * ช่องทางของคำขอ: UI ถ้า frontend ส่ง header มา มิฉะนั้น API.
     * <p>ไม่ยอมรับค่า MCP/SYSTEM จาก header เพื่อป้องกันการปลอมช่องทาง.</p>
     *
     * @return ช่องทาง
     */
    @Override
    public Channel channel() {
        // Step 1: ไม่มี request (เช่นงานเบื้องหลัง) ถือเป็น SYSTEM
        Optional<HttpServletRequest> req = request();
        if (req.isEmpty()) {
            return Channel.SYSTEM;
        }
        // Step 2: แยก UI กับ API จาก header
        return "UI".equalsIgnoreCase(req.get().getHeader(CHANNEL_HEADER)) ? Channel.UI : Channel.API;
    }

    /**
     * ตั้งผู้กระทำใน session (สร้าง session ถ้ายังไม่มี).
     *
     * @param request คำขอ HTTP
     * @param userId  id ผู้ใช้ที่ต้องการ
     * @return ผู้ใช้ที่ตั้งแล้ว (ว่างถ้าไม่พบหรือถูกปิดใช้งาน)
     */
    public Optional<User> setActor(HttpServletRequest request, String userId) {
        // Step 1: ตรวจว่าผู้ใช้มีอยู่และยังใช้งาน
        Optional<User> user = findActiveUser(userId);
        // Step 2: เก็บ id ใน session
        user.ifPresent(u -> request.getSession(true).setAttribute(ACTOR_ATTRIBUTE, u.id()));
        return user;
    }

    /**
     * ล้างผู้กระทำออกจาก session.
     *
     * @param request คำขอ HTTP
     */
    public void clearActor(HttpServletRequest request) {
        // Step 1: ลบ attribute ถ้ามี session
        HttpSession s = request.getSession(false);
        if (s != null) {
            s.removeAttribute(ACTOR_ATTRIBUTE);
        }
    }

    /**
     * ค้นผู้ใช้ที่ยังใช้งานตาม id.
     *
     * @param id id ผู้ใช้
     * @return ผู้ใช้
     */
    private Optional<User> findActiveUser(String id) {
        // Step 1: ค้นในการตั้งค่าปัจจุบัน
        return settings.load().getUsers().stream()
                .filter(u -> u.id().equals(id) && u.active())
                .findFirst();
    }

    /**
     * คำขอ HTTP ของเธรดปัจจุบัน.
     *
     * @return คำขอ (ว่างถ้าไม่ได้อยู่ใน request)
     */
    private Optional<HttpServletRequest> request() {
        // Step 1: อ่านจาก RequestContextHolder
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            return Optional.of(attrs.getRequest());
        }
        return Optional.empty();
    }
}
