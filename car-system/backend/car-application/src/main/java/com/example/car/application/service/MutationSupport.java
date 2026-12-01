package com.example.car.application.service;

import com.example.car.application.port.AuditLogRepository;
import com.example.car.application.port.CarRepository;
import com.example.car.application.port.CurrentUserService;
import com.example.car.application.port.SettingsRepository;
import com.example.car.application.support.Ids;
import com.example.car.application.support.MutationResult;
import com.example.car.domain.error.BusinessRuleException;
import com.example.car.domain.error.NotFoundException;
import com.example.car.domain.error.VersionConflictException;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.User;
import com.example.car.domain.rules.CarRules;
import com.example.car.domain.rules.RuleContext;
import com.example.car.domain.rules.RuleResult;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * โครงร่างร่วมของทุกคำสั่งที่แก้ไข CAR: ตรวจผู้กระทำ → โหลด → ตรวจ version → ตรวจกติกา → แก้ → บันทึก → AuditLog.
 */
final class MutationSupport {

    private final CarRepository cars;
    private final SettingsRepository settings;
    private final AuditLogRepository audit;
    private final CurrentUserService currentUser;
    private final Clock clock;

    /**
     * สร้างตัวช่วย.
     *
     * @param cars        repository ของ CAR
     * @param settings    repository ของการตั้งค่า
     * @param audit       repository ของ AuditLog
     * @param currentUser บริการผู้กระทำ
     * @param clock       นาฬิกา (ทดสอบได้)
     */
    MutationSupport(CarRepository cars, SettingsRepository settings, AuditLogRepository audit,
                    CurrentUserService currentUser, Clock clock) {
        this.cars = cars;
        this.settings = settings;
        this.audit = audit;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    /**
     * งานแก้ไขหนึ่งชิ้นที่ทำกับสำเนา CAR.
     */
    @FunctionalInterface
    interface Change {
        /**
         * แก้ไข CAR (ตรวจกติกาด้วย {@link Scope#require}) แล้วคืนรายละเอียดสำหรับ AuditLog.
         *
         * @param scope ขอบเขตของคำสั่ง (CAR, บริบทกติกา, คำเตือน)
         * @return รายละเอียดภาษาไทยสำหรับ AuditLog
         */
        String apply(Scope scope);
    }

    /**
     * ขอบเขตของคำสั่งหนึ่งครั้ง.
     */
    static final class Scope {
        final Car car;
        final RuleContext ctx;
        final User actor;
        final List<String> warnings = new ArrayList<>();

        /**
         * สร้างขอบเขต.
         *
         * @param car   สำเนา CAR ที่จะแก้
         * @param ctx   บริบทกติกา
         * @param actor ผู้กระทำ
         */
        Scope(Car car, RuleContext ctx, User actor) {
            this.car = car;
            this.ctx = ctx;
            this.actor = actor;
        }

        /**
         * บังคับผลตรวจกติกา: ถ้าไม่อนุญาตโยน {@link BusinessRuleException} (422) ถ้าอนุญาตเก็บคำเตือน.
         *
         * @param result ผลตรวจกติกา
         */
        void require(RuleResult result) {
            // Step 1: ถูกบล็อกให้หยุดทันที (ยังไม่มีอะไรถูกบันทึก)
            if (!result.allowed()) {
                throw new BusinessRuleException(result.blockers(), result.warnings());
            }
            // Step 2: เก็บคำเตือนไว้คืนให้ผู้เรียก
            result.warnings().stream().filter(w -> !warnings.contains(w)).forEach(warnings::add);
        }

        /**
         * เวลาปัจจุบัน.
         *
         * @return เวลาปัจจุบัน
         */
        OffsetDateTime now() {
            return ctx.now();
        }
    }

    /**
     * รันคำสั่งแก้ไข CAR แบบครบขั้นตอน.
     *
     * @param carId           รหัส CAR
     * @param expectedVersion เวอร์ชันที่ผู้เรียกอ่านมา
     * @param action          ชื่อการกระทำสำหรับ AuditLog
     * @param change          งานแก้ไข
     * @return CAR หลังบันทึกและคำเตือน
     */
    MutationResult mutate(String carId, long expectedVersion, String action, Change change) {
        // Step 1: ต้องเลือกผู้กระทำก่อน
        User actor = requireActor();
        // Step 2: โหลดสำเนา CAR
        Car car = cars.findById(carId).orElseThrow(() -> notFound(carId));
        // Step 3: ตรวจ version ก่อนทำงาน เพื่อแจ้ง 409 ชัดเจน (repository ตรวจซ้ำตอนบันทึก)
        if (car.getVersion() != expectedVersion) {
            throw new VersionConflictException(expectedVersion, car.getVersion());
        }
        // Step 4: แก้ไขสำเนาตามคำสั่ง (กติกาถูกตรวจภายใน change ผ่าน scope.require)
        Scope scope = new Scope(car, context(actor), actor);
        String detail = change.apply(scope);
        car.setUpdatedAt(scope.now());
        // Step 5: บันทึกแบบ optimistic concurrency
        Car saved = cars.update(car, expectedVersion);
        // Step 6: บันทึก AuditLog
        log(actor, saved, action, detail);
        return new MutationResult(saved, scope.warnings);
    }

    /**
     * บริบทกติกาจากค่าตั้งปัจจุบัน.
     *
     * @param actor ผู้กระทำ (อาจเป็น null)
     * @return บริบทกติกา
     */
    RuleContext context(User actor) {
        return new RuleContext(settings.load(), now(), actor);
    }

    /**
     * เวลาปัจจุบันตามนาฬิกาของระบบ (มี offset).
     *
     * @return เวลาปัจจุบัน
     */
    OffsetDateTime now() {
        return OffsetDateTime.now(clock);
    }

    /**
     * บังคับว่าต้องเลือกผู้กระทำแล้ว.
     *
     * @return ผู้กระทำ
     */
    User requireActor() {
        return currentUser.currentUser().orElseThrow(() -> new BusinessRuleException(CarRules.NO_ACTOR));
    }

    /**
     * บันทึก AuditLog ของ CAR.
     *
     * @param actor  ผู้กระทำ
     * @param car    CAR
     * @param action ชนิดการกระทำ
     * @param detail รายละเอียด
     */
    void log(User actor, Car car, String action, String detail) {
        audit.append(new AuditEntry(Ids.next("aud"), now(), actor.id(), actor.name(), currentUser.channel(),
                currentUser.onBehalfOf().orElse(null), car == null ? null : car.getId(),
                car == null ? null : car.getCarCode(), action, detail));
    }

    /**
     * สร้าง exception เมื่อไม่พบ CAR.
     *
     * @param carId รหัส
     * @return exception
     */
    static NotFoundException notFound(String carId) {
        return new NotFoundException("ไม่พบ CAR รหัส " + carId + " อาจถูกลบหรือรีเซ็ตข้อมูลแล้ว กรุณากลับไปหน้ารายการ CAR");
    }

    /**
     * เข้าถึง repository ของ CAR.
     *
     * @return repository
     */
    CarRepository cars() {
        return cars;
    }
}
