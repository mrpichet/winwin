package com.example.car.application.service;

import com.example.car.application.port.AuditLogRepository;
import com.example.car.application.port.CurrentUserService;
import com.example.car.application.port.DataAdminPort;
import com.example.car.application.port.SettingsRepository;
import com.example.car.application.support.Ids;
import com.example.car.domain.error.BusinessRuleException;
import com.example.car.domain.error.DomainValidationException;
import com.example.car.domain.error.VersionConflictException;
import com.example.car.domain.model.AnalysisMethod;
import com.example.car.domain.model.AuditEntry;
import com.example.car.domain.model.OrganizationalFocus;
import com.example.car.domain.model.Project;
import com.example.car.domain.model.Role;
import com.example.car.domain.model.Settings;
import com.example.car.domain.model.User;
import com.example.car.domain.rules.CarRules;
import com.example.car.domain.rules.DomainLimits;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import java.util.function.UnaryOperator;

/**
 * จัดการการตั้งค่าและข้อมูลอ้างอิง (ผู้ใช้, โครงการ, Organizational Focus, วิธีวิเคราะห์, ODC ฯลฯ)
 * ทุกการแก้ไขตรวจ version และบันทึก AuditLog.
 */
public class SettingsService {

    private final SettingsRepository repo;
    private final AuditLogRepository audit;
    private final CurrentUserService currentUser;
    private final DataAdminPort dataAdmin;
    private final Clock clock;

    /**
     * สร้าง service.
     *
     * @param repo        repository ของการตั้งค่า
     * @param audit       repository ของ AuditLog
     * @param currentUser บริการผู้กระทำ
     * @param dataAdmin   port สำหรับรีเซ็ตข้อมูล
     * @param clock       นาฬิกา
     */
    public SettingsService(SettingsRepository repo, AuditLogRepository audit, CurrentUserService currentUser,
                           DataAdminPort dataAdmin, Clock clock) {
        this.repo = repo;
        this.audit = audit;
        this.currentUser = currentUser;
        this.dataAdmin = dataAdmin;
        this.clock = clock;
    }

    /**
     * อ่านการตั้งค่าทั้งหมด.
     *
     * @return การตั้งค่า
     */
    public Settings get() {
        return repo.load();
    }

    /**
     * แก้การตั้งค่าทั่วไปด้วยฟังก์ชันแก้ไข (ใช้ร่วมกับทุก endpoint ของหน้าตั้งค่า).
     *
     * @param version เวอร์ชันที่อ่านมา
     * @param action  ชื่อการกระทำสำหรับ AuditLog
     * @param detail  รายละเอียด
     * @param change  ฟังก์ชันแก้ไขสำเนา
     * @return การตั้งค่าหลังบันทึก
     */
    public Settings update(long version, String action, String detail, UnaryOperator<Settings> change) {
        // Step 1: ต้องมีผู้กระทำ
        User actor = currentUser.currentUser().orElseThrow(() -> new BusinessRuleException(CarRules.NO_ACTOR));
        // Step 2: ตรวจ version
        Settings s = repo.load();
        if (s.getVersion() != version) {
            throw new VersionConflictException(version, s.getVersion());
        }
        // Step 3: แก้ไข ตรวจความถูกต้อง แล้วบันทึก
        Settings changed = change.apply(s);
        validate(changed);
        Settings saved = repo.save(changed, version);
        // Step 4: AuditLog
        audit.append(new AuditEntry(Ids.next("aud"), OffsetDateTime.now(clock), actor.id(), actor.name(),
                currentUser.channel(), currentUser.onBehalfOf().orElse(null), null, null, action, detail));
        return saved;
    }

    /**
     * เพิ่มหรือแก้ผู้ใช้ (ไม่มีรหัสผ่าน).
     *
     * @param version เวอร์ชัน
     * @param user    ผู้ใช้ (id ว่าง = เพิ่มใหม่)
     * @return การตั้งค่าหลังบันทึก
     */
    public Settings saveUser(long version, User user) {
        DomainLimits.check().required("name", user.name(), DomainLimits.SHORT_TEXT)
                .required("email", user.email(), DomainLimits.SHORT_TEXT)
                .fail(user.email() != null && !user.email().matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$"), "email", "รูปแบบอีเมลไม่ถูกต้อง")
                .fail(user.roles().isEmpty(), "roles", "ต้องมีอย่างน้อย 1 บทบาท").throwIfInvalid();
        User u = user.id() == null || user.id().isBlank()
                ? new User(Ids.next("u"), user.name().trim(), user.email().trim(), user.roles(), user.team(), user.active()) : user;
        return update(version, "USER_SAVED", "บันทึกผู้ใช้ " + u.name() + " บทบาท " + u.roles(),
                s -> upsert(s, Settings::getUsers, Settings::setUsers, u, x -> x.id().equals(u.id())));
    }

    /**
     * เพิ่มหรือแก้โครงการ.
     *
     * @param version เวอร์ชัน
     * @param project โครงการ
     * @return การตั้งค่าหลังบันทึก
     */
    public Settings saveProject(long version, Project project) {
        DomainLimits.check().required("code", project.code(), 50).required("name", project.name(), DomainLimits.SHORT_TEXT)
                .throwIfInvalid();
        Project p = new Project(project.code().trim(), project.name().trim(), project.active());
        return update(version, "PROJECT_SAVED", "บันทึกโครงการ " + p.code() + " " + p.name(),
                s -> upsert(s, Settings::getProjects, Settings::setProjects, p, x -> x.code().equals(p.code())));
    }

    /**
     * เพิ่มหรือแก้ Organizational Focus.
     *
     * @param version เวอร์ชัน
     * @param focus   รายการ (id ว่าง = เพิ่มใหม่)
     * @return การตั้งค่าหลังบันทึก
     */
    public Settings saveFocus(long version, OrganizationalFocus focus) {
        DomainLimits.check().required("name", focus.name(), DomainLimits.SHORT_TEXT)
                .maxLength("description", focus.description(), DomainLimits.LONG_TEXT).throwIfInvalid();
        OrganizationalFocus f = focus.id() == null || focus.id().isBlank()
                ? new OrganizationalFocus(Ids.next("of"), focus.name().trim(), focus.description(), focus.active()) : focus;
        return update(version, "FOCUS_SAVED", "บันทึก Organizational Focus " + f.name(),
                s -> upsert(s, Settings::getOrganizationalFocus, Settings::setOrganizationalFocus, f, x -> x.id().equals(f.id())));
    }

    /**
     * เพิ่มหรือแก้วิธีวิเคราะห์ใน Catalog.
     *
     * @param version เวอร์ชัน
     * @param method  วิธีวิเคราะห์ (id ว่าง = เพิ่มใหม่)
     * @return การตั้งค่าหลังบันทึก
     */
    public Settings saveMethod(long version, AnalysisMethod method) {
        DomainLimits.check().required("name", method.name(), DomainLimits.SHORT_TEXT)
                .fail(method.stages().isEmpty(), "stages", "ต้องเลือกอย่างน้อย 1 ขั้นตอน")
                .maxLength("suitableFor", method.suitableFor(), DomainLimits.LONG_TEXT)
                .maxLength("limitations", method.limitations(), DomainLimits.LONG_TEXT)
                .maxLength("resultType", method.resultType(), DomainLimits.SHORT_TEXT)
                .fail(method.toolLevel() == null, "toolLevel", "กรุณาเลือกระดับการรองรับ").throwIfInvalid();
        AnalysisMethod m = method.id() == null || method.id().isBlank()
                ? new AnalysisMethod(Ids.next("m"), method.name().trim(), method.stages(), method.suitableFor(),
                method.limitations(), method.resultType(), method.brainstorming(), method.toolLevel(), method.kind(),
                method.active()) : method;
        return update(version, "METHOD_SAVED", "บันทึกวิธีวิเคราะห์ " + m.name(),
                s -> upsert(s, Settings::getAnalysisMethods, Settings::setAnalysisMethods, m, x -> x.id().equals(m.id())));
    }

    /**
     * รีเซ็ตเป็นข้อมูลตัวอย่าง (backend สำรองไฟล์ก่อนเสมอ) — UI ต้องมี confirm.
     *
     * @return ชื่อไฟล์สำรอง
     */
    public String resetToSeed() {
        // Step 1: ต้องมีผู้กระทำ
        User actor = currentUser.currentUser().orElseThrow(() -> new BusinessRuleException(CarRules.NO_ACTOR));
        // Step 2: สำรองแล้วรีเซ็ต
        String backup = dataAdmin.resetToSeed();
        // Step 3: AuditLog (ในข้อมูลชุดใหม่)
        audit.append(new AuditEntry(Ids.next("aud"), OffsetDateTime.now(clock), actor.id(), actor.name(),
                currentUser.channel(), null, null, null, "SEED_RESET",
                "รีเซ็ตเป็นข้อมูลตัวอย่าง (ไฟล์สำรอง: " + (backup == null ? "-" : backup) + ")"));
        return backup;
    }

    /**
     * ตรวจความถูกต้องของการตั้งค่าทั้งชุด.
     *
     * @param s การตั้งค่า
     */
    static void validate(Settings s) {
        // Step 1: ค่าตัวเลข
        DomainLimits.Checker k = DomainLimits.check()
                .range("alertDaysDefault", s.getAlertDaysDefault(), 0, 365)
                .range("followUpDaysDefault", s.getFollowUpDaysDefault(), 1, 365)
                .range("longHoldDays", s.getLongHoldDays(), 1, 365)
                .range("fmeaHighSeverity", s.getFmeaHighSeverity(), 1, 10)
                .range("fmeaRpnThreshold", s.getFmeaRpnThreshold(), 1, 1000)
                .range("minSampleSizeWarning", s.getMinSampleSizeWarning(), 2, 10000)
                .required("carCodePattern", s.getCarCodePattern(), 50)
                .fail(s.getYearFormat() == null, "yearFormat", "กรุณาเลือกรูปแบบปี")
                .maxItems("users", s.getUsers(), 500).maxItems("teams", s.getTeams(), 100)
                .maxItems("processes", s.getProcesses(), 100).maxItems("projects", s.getProjects(), 500);
        s.getAlertDaysByPriority().forEach((p, d) -> k.range("alertDaysByPriority." + p, d == null ? -1 : d, 0, 365));
        // Step 2: ต้องมีผู้ใช้ EPG และ PM อย่างน้อยอย่างละคนเพื่อให้อนุมัติการคัดเลือกปัญหาได้ (เตือนด้วยข้อผิดพลาด)
        k.fail(s.getUsers().stream().noneMatch(u -> u.active() && u.hasRole(Role.EPG)), "users", "ต้องมีผู้ใช้บทบาท EPG อย่างน้อย 1 คน");
        k.fail(s.getUsers().stream().noneMatch(u -> u.active() && u.hasRole(Role.PM)), "users", "ต้องมีผู้ใช้บทบาท PM อย่างน้อย 1 คน");
        // Step 3: อีเมลผู้ใช้ไม่ซ้ำ
        Set<String> emails = new HashSet<>();
        for (User u : s.getUsers()) {
            k.fail(!emails.add(u.email().toLowerCase()), "users", "อีเมลซ้ำ: " + u.email());
        }
        k.fail(!s.getCarCodePattern().contains("{N"), "carCodePattern", "รูปแบบต้องมี {NNNN} สำหรับเลขลำดับ");
        k.throwIfInvalid();
        if (s.getOdcOptions() == null) {
            throw new DomainValidationException("odcOptions", "ต้องมีชุดค่า ODC");
        }
    }

    /**
     * เพิ่มหรือแทนที่รายการในรายการของการตั้งค่า.
     *
     * @param s      การตั้งค่า
     * @param getter ตัวอ่านรายการ
     * @param setter ตัวกำหนดรายการ
     * @param item   รายการใหม่
     * @param match  เงื่อนไขหาของเดิม
     * @param <T>    ชนิด
     * @return การตั้งค่าที่แก้แล้ว
     */
    private static <T> Settings upsert(Settings s, Function<Settings, List<T>> getter,
                                       java.util.function.BiConsumer<Settings, List<T>> setter, T item,
                                       java.util.function.Predicate<T> match) {
        List<T> list = new ArrayList<>(getter.apply(s));
        boolean replaced = false;
        for (int i = 0; i < list.size(); i++) {
            if (match.test(list.get(i))) {
                list.set(i, item);
                replaced = true;
            }
        }
        if (!replaced) {
            list.add(item);
        }
        setter.accept(s, list);
        return s;
    }
}
