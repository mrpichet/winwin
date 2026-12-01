package com.example.car.domain.rules;

import com.example.car.domain.error.DomainValidationException;
import com.example.car.domain.error.FieldError;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

/**
 * ข้อจำกัดของข้อมูลนำเข้าใน Domain Layer (ชั้นที่สองต่อจาก Bean Validation): ความยาวข้อความ จำนวนรายการ
 * ขนาด CSV และรูปแบบลิงก์หลักฐาน.
 */
public final class DomainLimits {

    /** ความยาวข้อความสั้นสูงสุด */
    public static final int SHORT_TEXT = 200;
    /** ความยาวข้อความยาวสูงสุด */
    public static final int LONG_TEXT = 4000;
    /** ความยาว URL สูงสุด */
    public static final int URL_MAX = 2048;
    /** จำนวนรายการสูงสุดต่อรายการย่อย */
    public static final int MAX_ITEMS = 200;
    /** ขนาด CSV สูงสุด (ไบต์) */
    public static final int CSV_MAX_BYTES = 100_000;
    /** จำนวนแถว CSV สูงสุด */
    public static final int CSV_MAX_ROWS = 500;

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private DomainLimits() {
    }

    /**
     * ตัวสะสมข้อผิดพลาด เพื่อรายงานหลายฟิลด์พร้อมกัน.
     */
    public static final class Checker {
        private final List<FieldError> errors = new ArrayList<>();

        /**
         * บังคับข้อความต้องไม่ว่างและไม่ยาวเกิน.
         *
         * @param field ชื่อฟิลด์
         * @param value ค่า
         * @param max   ความยาวสูงสุด
         * @return this
         */
        public Checker required(String field, String value, int max) {
            // Step 1: ตรวจว่าง แล้วจึงตรวจความยาว
            if (value == null || value.isBlank()) {
                errors.add(new FieldError(field, "กรุณากรอกข้อมูลนี้"));
            } else {
                maxLength(field, value, max);
            }
            return this;
        }

        /**
         * บังคับความยาวสูงสุดของข้อความ (ถ้ามีค่า).
         *
         * @param field ชื่อฟิลด์
         * @param value ค่า
         * @param max   ความยาวสูงสุด
         * @return this
         */
        public Checker maxLength(String field, String value, int max) {
            if (value != null && value.length() > max) {
                errors.add(new FieldError(field, "ยาวเกิน " + max + " ตัวอักษร กรุณาย่อข้อความ"));
            }
            return this;
        }

        /**
         * บังคับจำนวนรายการสูงสุด.
         *
         * @param field ชื่อฟิลด์
         * @param items รายการ
         * @param max   จำนวนสูงสุด
         * @return this
         */
        public Checker maxItems(String field, Collection<?> items, int max) {
            if (items != null && items.size() > max) {
                errors.add(new FieldError(field, "มีได้ไม่เกิน " + max + " รายการ"));
            }
            return this;
        }

        /**
         * บังคับช่วงของตัวเลขจำนวนเต็ม.
         *
         * @param field ชื่อฟิลด์
         * @param value ค่า
         * @param min   ค่าต่ำสุด
         * @param max   ค่าสูงสุด
         * @return this
         */
        public Checker range(String field, int value, int min, int max) {
            if (value < min || value > max) {
                errors.add(new FieldError(field, "ต้องอยู่ระหว่าง " + min + " ถึง " + max));
            }
            return this;
        }

        /**
         * ตรวจลิงก์หลักฐานให้เป็น http/https และไม่ยาวเกิน (ถ้ามีค่า).
         *
         * @param field ชื่อฟิลด์
         * @param url   ลิงก์
         * @return this
         */
        public Checker url(String field, String url) {
            if (url != null && !url.isBlank() && !isSafeUrl(url)) {
                errors.add(new FieldError(field, "ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https:// และยาวไม่เกิน " + URL_MAX + " ตัวอักษร"));
            }
            return this;
        }

        /**
         * เพิ่มข้อผิดพลาดเองเมื่อเงื่อนไขเป็นจริง.
         *
         * @param condition เงื่อนไขที่ถือว่าผิด
         * @param field     ชื่อฟิลด์
         * @param message   ข้อความ
         * @return this
         */
        public Checker fail(boolean condition, String field, String message) {
            if (condition) {
                errors.add(new FieldError(field, message));
            }
            return this;
        }

        /**
         * โยน exception ถ้ามีข้อผิดพลาด.
         *
         * @throws DomainValidationException ถ้ามีข้อผิดพลาดอย่างน้อย 1 รายการ
         */
        public void throwIfInvalid() {
            if (!errors.isEmpty()) {
                throw new DomainValidationException(errors);
            }
        }
    }

    /**
     * เริ่มตรวจข้อมูล.
     *
     * @return ตัวตรวจใหม่
     */
    public static Checker check() {
        return new Checker();
    }

    /**
     * ตรวจว่าลิงก์ปลอดภัยสำหรับแสดงเป็นลิงก์ (http/https เท่านั้น มี host และยาวไม่เกินกำหนด).
     *
     * @param url ลิงก์
     * @return true ถ้าปลอดภัย
     */
    public static boolean isSafeUrl(String url) {
        // Step 1: ตรวจความยาว
        if (url == null || url.length() > URL_MAX) {
            return false;
        }
        // Step 2: แยกวิเคราะห์ URI และตรวจ scheme/host
        try {
            URI uri = new URI(url.trim());
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            return (scheme.equals("http") || scheme.equals("https")) && uri.getHost() != null;
        } catch (URISyntaxException e) {
            return false;
        }
    }
}
