package car.domain.error;

/**
 * ผู้ใช้ไม่มีสิทธิ์ทำรายการนี้ (แปลงเป็น HTTP 403).
 */
public class AccessDeniedException extends RuntimeException {

    /**
     * สร้าง exception.
     *
     * @param message ข้อความภาษาไทยที่แสดงให้ผู้ใช้
     */
    public AccessDeniedException(String message) {
        super(message);
    }
}
