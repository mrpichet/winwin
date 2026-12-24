package car.domain.flow;

import car.domain.error.FieldError;
import car.domain.model.CarLevel;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * ขอบเขตของ CAR Flow (ขั้นที่ 1).
 *
 * <ul>
 *   <li>Organization CAR: หลายโครงการ (≥ 2) <b>หรือ</b> ช่วงวันที่</li>
 *   <li>Project CAR: 1 โครงการเท่านั้น</li>
 * </ul>
 *
 * @param level        ระดับ CAR
 * @param mode         วิธีกำหนดขอบเขต
 * @param projectCodes รหัสโครงการที่เลือก (ว่างเมื่อ mode = DATE_RANGE)
 * @param from         วันเริ่ม (เฉพาะ DATE_RANGE)
 * @param to           วันสิ้นสุด (เฉพาะ DATE_RANGE)
 */
public record FlowScope(CarLevel level, ScopeMode mode, List<String> projectCodes, LocalDate from, LocalDate to) {

    /** ช่วงวันที่ยาวที่สุดที่อนุญาต (วัน) เพื่อจำกัดปริมาณข้อมูล */
    public static final int MAX_RANGE_DAYS = 3 * 366;

    /**
     * ทำสำเนาแบบ immutable และป้องกัน null.
     */
    public FlowScope {
        projectCodes = projectCodes == null ? List.of() : projectCodes.stream().distinct().toList();
    }

    /**
     * ตรวจความถูกต้องของขอบเขตตามระดับ CAR.
     *
     * @param knownProjects รหัสโครงการที่มีอยู่จริงและเปิดใช้งาน
     * @return รายการข้อผิดพลาด (ว่าง = ผ่าน)
     */
    public List<FieldError> validate(List<String> knownProjects) {
        List<FieldError> errors = new ArrayList<>();
        // Step 1: ต้องระบุระดับและวิธีกำหนดขอบเขต
        if (level == null) {
            errors.add(new FieldError("level", "กรุณาเลือกระดับ CAR (องค์กร หรือ โครงการ)"));
            return errors;
        }
        if (mode == null) {
            errors.add(new FieldError("mode", "กรุณาเลือกวิธีกำหนดขอบเขต"));
            return errors;
        }
        // Step 2: กติกาตามระดับ
        switch (level) {
            case PROJECT -> {
                if (mode != ScopeMode.PROJECTS || projectCodes.size() != 1) {
                    errors.add(new FieldError("projectCodes", "Project CAR ต้องเลือกโครงการ 1 โครงการพอดี"));
                }
            }
            case ORGANIZATION -> {
                if (mode == ScopeMode.PROJECTS && projectCodes.size() < 2) {
                    errors.add(new FieldError("projectCodes", "Organization CAR แบบเลือกโครงการ ต้องเลือกอย่างน้อย 2 โครงการ"));
                }
                if (mode == ScopeMode.DATE_RANGE) {
                    validateRange(errors);
                }
            }
        }
        if (mode == ScopeMode.PROJECTS && from != null && to != null) {
            validateRange(errors);
        }
        // Step 3: โครงการต้องมีอยู่จริง
        for (String code : projectCodes) {
            if (!knownProjects.contains(code)) {
                errors.add(new FieldError("projectCodes", "ไม่พบโครงการ " + code));
            }
        }
        return errors;
    }

    private void validateRange(List<FieldError> errors) {
        if (from == null || to == null) {
            errors.add(new FieldError("from", "กรุณาระบุวันเริ่มและวันสิ้นสุด"));
        } else if (from.isAfter(to)) {
            errors.add(new FieldError("to", "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม"));
        } else if (from.plusDays(MAX_RANGE_DAYS).isBefore(to)) {
            errors.add(new FieldError("to", "ช่วงวันที่ต้องไม่เกิน 3 ปี"));
        }
    }

    /**
     * ตรวจว่าบันทึกปัญหาอยู่ในขอบเขตนี้หรือไม่.
     *
     * @param record บันทึกปัญหา
     * @return true ถ้าอยู่ในขอบเขต
     */
    public boolean includes(ProblemRecord record) {
        // Step 1: ตามวิธีกำหนดขอบเขต (PROJECTS สามารถกรองช่วงวันที่ Period ร่วมด้วยได้เมื่อระบุ from/to)
        return switch (mode) {
            case PROJECTS -> projectCodes.contains(record.projectCode())
                    && (from == null || to == null
                    || (record.occurredOn() != null && !record.occurredOn().isBefore(from)
                    && !record.occurredOn().isAfter(to)));
            case DATE_RANGE -> record.occurredOn() != null && !record.occurredOn().isBefore(from)
                    && !record.occurredOn().isAfter(to);
        };
    }
}
