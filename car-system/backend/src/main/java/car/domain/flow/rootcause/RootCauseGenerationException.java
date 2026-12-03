package car.domain.flow.rootcause;

/**
 * ตัวสร้างสาเหตุทำงานไม่สำเร็จ (เช่น LLM timeout หรือผลไม่ตรง schema).
 */
public class RootCauseGenerationException extends RuntimeException {

    /**
     * สร้าง exception.
     *
     * @param message ข้อความ
     * @param cause   สาเหตุ (อาจเป็น null)
     */
    public RootCauseGenerationException(String message, Throwable cause) {
        super(message, cause);
    }
}
