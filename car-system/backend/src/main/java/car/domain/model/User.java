package car.domain.model;

import java.util.Set;

/**
 * บุคลากรในระบบ (ยังไม่มีรหัสผ่านเพราะเวอร์ชันนี้ยังไม่มี Authentication).
 *
 * @param id     รหัสผู้ใช้
 * @param name   ชื่อ-นามสกุล
 * @param email  อีเมล
 * @param roles  บทบาท (มีได้หลายบทบาท)
 * @param team   ทีมที่สังกัด
 * @param active   ยังใช้งานอยู่หรือไม่
 * @param projects รหัสโครงการที่เป็นสมาชิก (ใช้กับสิทธิ์ระดับโครงการของ CAR Flow)
 */
public record User(String id, String name, String email, Set<Role> roles, String team, boolean active,
                   Set<String> projects) {

    /**
     * สร้าง User พร้อมทำสำเนาชุดบทบาทแบบแก้ไขไม่ได้.
     *
     * @param id     รหัสผู้ใช้
     * @param name   ชื่อ-นามสกุล
     * @param email  อีเมล
     * @param roles  บทบาท
     * @param team   ทีม
     * @param active ยังใช้งานอยู่หรือไม่
     * @param projects โครงการที่เป็นสมาชิก
     */
    public User {
        // Step 1: ป้องกัน null และทำสำเนาแบบ immutable
        roles = roles == null ? Set.of() : Set.copyOf(roles);
        projects = projects == null ? Set.of() : Set.copyOf(projects);
    }

    /**
     * สร้าง User ที่ยังไม่สังกัดโครงการใด (คงรูปแบบเดิมก่อนมี CAR Flow).
     *
     * @param id     รหัสผู้ใช้
     * @param name   ชื่อ-นามสกุล
     * @param email  อีเมล
     * @param roles  บทบาท
     * @param team   ทีม
     * @param active ยังใช้งานอยู่หรือไม่
     */
    public User(String id, String name, String email, Set<Role> roles, String team, boolean active) {
        this(id, name, email, roles, team, active, Set.of());
    }

    /**
     * เป็นสมาชิกโครงการหรือไม่.
     *
     * @param projectCode รหัสโครงการ
     * @return true ถ้าเป็นสมาชิก
     */
    public boolean isMemberOf(String projectCode) {
        return projectCode != null && projects.contains(projectCode);
    }

    /**
     * ตรวจว่าผู้ใช้มีบทบาทที่กำหนดหรือไม่.
     *
     * @param role บทบาทที่ต้องการตรวจ
     * @return true ถ้ามีบทบาทนั้น
     */
    public boolean hasRole(Role role) {
        return roles.contains(role);
    }

    /**
     * ตรวจว่าเป็นผู้ทบทวน (Reviewer, EPG หรือ PM) ซึ่งมีสิทธิ์ทางธุรกิจในการอนุมัติ/Reject/Reopen.
     *
     * @return true ถ้าเป็นผู้ทบทวนประเภทใดประเภทหนึ่ง
     */
    public boolean isReviewer() {
        return hasRole(Role.REVIEWER) || hasRole(Role.EPG) || hasRole(Role.PM);
    }
}
