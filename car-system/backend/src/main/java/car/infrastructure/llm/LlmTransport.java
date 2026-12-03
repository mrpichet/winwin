package car.infrastructure.llm;

import java.time.Duration;

/**
 * ช่องทางส่งคำขอไปยัง LLM (แยกออกมาเพื่อทดสอบด้วย mock และเปลี่ยน implementation ได้).
 */
@FunctionalInterface
public interface LlmTransport {

    /**
     * ส่งคำขอ Messages API (JSON) และคืน JSON ของคำตอบ.
     *
     * @param requestJson เนื้อหาคำขอ
     * @param timeout     เวลารอสูงสุด
     * @return เนื้อหาคำตอบ
     * @throws LlmTransportException เมื่อเชื่อมต่อไม่ได้ หมดเวลา หรือได้สถานะผิดพลาด
     */
    String send(String requestJson, Duration timeout);

    /**
     * ข้อผิดพลาดจากการส่งคำขอ.
     */
    class LlmTransportException extends RuntimeException {

        /** ควรลองใหม่หรือไม่ (timeout, 429, 5xx) */
        private final boolean retryable;

        /**
         * สร้าง exception.
         *
         * @param message   ข้อความ
         * @param retryable ลองใหม่ได้หรือไม่
         * @param cause     สาเหตุ
         */
        public LlmTransportException(String message, boolean retryable, Throwable cause) {
            super(message, cause);
            this.retryable = retryable;
        }

        /**
         * ลองใหม่ได้หรือไม่.
         *
         * @return true ถ้าลองใหม่ได้
         */
        public boolean retryable() {
            return retryable;
        }
    }
}
