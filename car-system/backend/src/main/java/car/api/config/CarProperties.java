package car.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * ค่าตั้งของระบบจาก application.properties หรือ environment variable
 * (เช่น CAR_DATA_FILE, CAR_DATA_BACKUP_COUNT, CAR_TIMEZONE).
 *
 * @param data     ตั้งค่าไฟล์ข้อมูล
 * @param timezone  โซนเวลาของธุรกิจ (ค่าเริ่มต้น Asia/Bangkok)
 * @param rootCause ตั้งค่าตัวสร้างสาเหตุราก (LLM ปิดเป็นค่าเริ่มต้น)
 */
@ConfigurationProperties(prefix = "car")
public record CarProperties(Data data, String timezone, RootCause rootCause) {

    /**
     * ตั้งค่าไฟล์ JSON snapshot.
     *
     * @param file        path ของไฟล์ข้อมูล
     * @param backupCount จำนวนไฟล์สำรองที่เก็บไว้ล่าสุด
     */
    public record Data(String file, Integer backupCount) {
    }

    /**
     * การตั้งค่าตัวสร้างสาเหตุราก (ขั้นที่ 6 ของ CAR Flow).
     *
     * @param llm การตั้งค่า LLM (ทางเลือก)
     */
    public record RootCause(Llm llm) {
    }

    /**
     * การตั้งค่า LLM generator — ปิดเป็นค่าเริ่มต้น และส่งเฉพาะชื่อหมวดถ้าไม่เปิด sendProblemDetails.
     *
     * @param enabled            เปิดใช้หรือไม่ (ค่าเริ่มต้น false)
     * @param model              รหัสโมเดล
     * @param timeoutSeconds     เวลารอต่อครั้ง (วินาที)
     * @param maxRetries         จำนวนครั้งที่ลองใหม่
     * @param sendProblemDetails ส่งรายละเอียดปัญหาหรือไม่ (ค่าเริ่มต้น false)
     */
    public record Llm(boolean enabled, String model, Integer timeoutSeconds, Integer maxRetries, boolean sendProblemDetails) {
    }

    /**
     * ใส่ค่าเริ่มต้นให้ค่าที่ไม่ได้กำหนด.
     *
     * @param data     ตั้งค่าไฟล์ข้อมูล
     * @param timezone โซนเวลา
     */
    public CarProperties {
        // Step 1: ค่าเริ่มต้นที่ปลอดภัยสำหรับการรันบนเครื่องผู้ใช้
        if (data == null) {
            data = new Data(null, null);
        }
        if (data.file() == null || data.file().isBlank()) {
            data = new Data("./data/car-data.json", data.backupCount());
        }
        if (data.backupCount() == null || data.backupCount() < 1) {
            data = new Data(data.file(), 10);
        }
        // Step 2: LLM ปิดเป็นค่าเริ่มต้น พร้อม timeout/retry ที่จำกัด
        Llm llm = rootCause == null || rootCause.llm() == null ? new Llm(false, null, null, null, false) : rootCause.llm();
        rootCause = new RootCause(new Llm(llm.enabled(),
                llm.model() == null || llm.model().isBlank() ? "claude-opus-5-5" : llm.model(),
                llm.timeoutSeconds() == null || llm.timeoutSeconds() < 1 ? 20 : Math.min(llm.timeoutSeconds(), 120),
                llm.maxRetries() == null || llm.maxRetries() < 0 ? 1 : Math.min(llm.maxRetries(), 3),
                llm.sendProblemDetails()));
        // Step 3: โซนเวลาเริ่มต้นเป็นกรุงเทพฯ
        if (timezone == null || timezone.isBlank()) {
            timezone = "Asia/Bangkok";
        }
    }
}
