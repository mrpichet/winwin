package com.example.car.domain.error;

/**
 * ไม่พบทรัพยากร (แปลงเป็น HTTP 404).
 */
public class NotFoundException extends RuntimeException {

    /**
     * สร้าง exception.
     *
     * @param message ข้อความภาษาไทย
     */
    public NotFoundException(String message) {
        super(message);
    }
}
