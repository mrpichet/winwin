package com.example.car.domain.error;

/**
 * ข้อผิดพลาดของฟิลด์ข้อมูลนำเข้า.
 *
 * @param field   ชื่อฟิลด์
 * @param message ข้อความภาษาไทยบอกวิธีแก้
 */
public record FieldError(String field, String message) {
}
