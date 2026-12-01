package com.example.car.domain.error;

import java.util.List;

/**
 * ข้อมูลนำเข้าไม่ถูกต้องตามข้อจำกัดของ domain (แปลงเป็น HTTP 400).
 */
public class DomainValidationException extends RuntimeException {

    private final transient List<FieldError> errors;

    /**
     * สร้าง exception จากรายการข้อผิดพลาด.
     *
     * @param errors รายการข้อผิดพลาดของฟิลด์
     */
    public DomainValidationException(List<FieldError> errors) {
        super("ข้อมูลไม่ถูกต้อง: " + errors);
        this.errors = List.copyOf(errors);
    }

    /**
     * สร้าง exception จากฟิลด์เดียว.
     *
     * @param field   ชื่อฟิลด์
     * @param message ข้อความ
     */
    public DomainValidationException(String field, String message) {
        this(List.of(new FieldError(field, message)));
    }

    /**
     * คืนรายการข้อผิดพลาด.
     *
     * @return รายการข้อผิดพลาดของฟิลด์
     */
    public List<FieldError> errors() {
        return errors;
    }
}
