package car.domain.flow.rootcause;

import car.domain.error.FieldError;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Schema เดียวที่ใช้ตรวจผลวิเคราะห์สาเหตุทุกแหล่ง (ระบบกฎ, LLM, และข้อมูลที่ผู้ใช้บันทึก).
 */
public final class RootCauseSchema {

    /** จำนวนรายการสูงสุด */
    public static final int MAX_ITEMS = 60;
    /** ความยาวข้อความสูงสุดต่อช่อง */
    public static final int MAX_TEXT = 500;

    private RootCauseSchema() {
    }

    /**
     * ตรวจผลวิเคราะห์.
     *
     * @param analysis ผลวิเคราะห์
     * @return ข้อผิดพลาด (ว่าง = ผ่าน)
     */
    public static List<FieldError> validate(RootCauseAnalysis analysis) {
        List<FieldError> errors = new ArrayList<>();
        // Step 1: ต้องมีอย่างน้อย 1 รายการ และไม่เกินขีดจำกัด
        if (analysis == null || analysis.items().isEmpty()) {
            errors.add(new FieldError("items", "ต้องมีรายการสาเหตุอย่างน้อย 1 รายการ"));
            return errors;
        }
        if (analysis.items().size() > MAX_ITEMS) {
            errors.add(new FieldError("items", "รายการสาเหตุต้องไม่เกิน " + MAX_ITEMS + " รายการ"));
        }
        // Step 2: ตรวจแต่ละรายการตามชนิด (pattern matching บน sealed interface)
        Set<String> ids = new HashSet<>();
        int row = 0;
        for (RootCauseItem item : analysis.items()) {
            String f = "items[" + row++ + "]";
            if (item.id() == null || item.id().isBlank() || !ids.add(item.id())) {
                errors.add(new FieldError(f + ".id", "รหัสรายการว่างหรือซ้ำ"));
            }
            switch (item) {
                case FishboneItem fb -> {
                    if (fb.category() == null) {
                        errors.add(new FieldError(f + ".category", "กรุณาเลือกกิ่ง 6M"));
                    }
                    text(errors, f + ".cause", fb.cause(), "สาเหตุ");
                }
                case WhyItem w -> {
                    if (w.level() < 1 || w.level() > 5) {
                        errors.add(new FieldError(f + ".level", "ลำดับ Why ต้องอยู่ระหว่าง 1–5"));
                    }
                    text(errors, f + ".question", w.question(), "คำถาม");
                    text(errors, f + ".answer", w.answer(), "คำตอบ");
                }
                case FmeaItem fm -> {
                    text(errors, f + ".failureMode", fm.failureMode(), "รูปแบบความล้มเหลว");
                    text(errors, f + ".effect", fm.effect(), "ผลกระทบ");
                    text(errors, f + ".cause", fm.cause(), "สาเหตุ");
                    score(errors, f + ".severity", fm.severity(), "S");
                    score(errors, f + ".occurrence", fm.occurrence(), "O");
                    score(errors, f + ".detection", fm.detection(), "D");
                }
            }
        }
        return errors;
    }

    private static void text(List<FieldError> errors, String field, String value, String label) {
        if (value == null || value.isBlank()) {
            errors.add(new FieldError(field, "กรุณากรอก" + label));
        } else if (value.length() > MAX_TEXT) {
            errors.add(new FieldError(field, label + "ต้องไม่เกิน " + MAX_TEXT + " ตัวอักษร"));
        }
    }

    private static void score(List<FieldError> errors, String field, int value, String label) {
        if (value < 1 || value > 10) {
            errors.add(new FieldError(field, label + " ต้องอยู่ระหว่าง 1–10"));
        }
    }
}
