package car.domain.flow;

import car.domain.model.CarLevel;
import car.domain.model.Role;
import car.domain.model.User;

/**
 * สิทธิ์ระดับองค์กร/โครงการของ CAR Flow.
 *
 * <ul>
 *   <li>EPG และ ADMIN: ดูและแก้ไขได้ทุก CAR</li>
 *   <li>Organization CAR: ดูได้โดย REVIEWER/ANALYST/PM, แก้ไขได้เฉพาะ EPG/ADMIN</li>
 *   <li>Project CAR: ดูได้โดยสมาชิกโครงการ, แก้ไขได้โดยสมาชิกโครงการที่เป็น ANALYST/PM/REPORTER</li>
 * </ul>
 */
public final class FlowAccessPolicy {

    private FlowAccessPolicy() {
    }

    /**
     * ดูได้หรือไม่.
     *
     * @param user  ผู้ใช้ (null = ยังไม่เลือก)
     * @param scope ขอบเขตของ CAR
     * @return true ถ้าดูได้
     */
    public static boolean canView(User user, FlowScope scope) {
        // Step 1: ผู้ใช้ต้องเปิดใช้งาน
        if (user == null || !user.active() || scope == null) {
            return false;
        }
        if (orgWide(user)) {
            return true;
        }
        // Step 2: ตามระดับ
        return switch (scope.level()) {
            case ORGANIZATION -> user.hasRole(Role.REVIEWER) || user.hasRole(Role.ANALYST) || user.hasRole(Role.PM);
            case PROJECT -> scope.projectCodes().stream().allMatch(user::isMemberOf);
        };
    }

    /**
     * แก้ไขได้หรือไม่ (รวมการสร้าง).
     *
     * @param user  ผู้ใช้
     * @param scope ขอบเขตของ CAR
     * @return true ถ้าแก้ไขได้
     */
    public static boolean canEdit(User user, FlowScope scope) {
        // Step 1: ผู้ใช้ต้องเปิดใช้งาน
        if (user == null || !user.active() || scope == null || scope.level() == null) {
            return false;
        }
        if (orgWide(user)) {
            return true;
        }
        // Step 2: Project CAR — สมาชิกโครงการที่มีบทบาทเกี่ยวข้อง
        boolean projectRole = user.hasRole(Role.ANALYST) || user.hasRole(Role.PM) || user.hasRole(Role.REPORTER);
        return scope.level() == CarLevel.PROJECT && projectRole && !scope.projectCodes().isEmpty()
                && scope.projectCodes().stream().allMatch(user::isMemberOf);
    }

    /**
     * ดูบันทึกปัญหาของโครงการได้หรือไม่ (ใช้กรองข้อมูลที่ส่งออก).
     *
     * @param user        ผู้ใช้
     * @param projectCode รหัสโครงการ
     * @return true ถ้าดูได้
     */
    public static boolean canSeeProject(User user, String projectCode) {
        return user != null && (orgWide(user) || user.isMemberOf(projectCode));
    }

    private static boolean orgWide(User user) {
        return user.hasRole(Role.EPG) || user.hasRole(Role.ADMIN);
    }
}
