package car.infrastructure.llm;

import java.time.Duration;

/**
 * การตั้งค่าของ LLM root-cause generator (ปิดเป็นค่าเริ่มต้น).
 *
 * @param model               รหัสโมเดล
 * @param timeout             เวลารอต่อครั้ง
 * @param maxRetries          จำนวนครั้งที่ลองใหม่สูงสุด (ไม่รวมครั้งแรก)
 * @param sendProblemDetails  ส่งรายละเอียดปัญหาหรือไม่ (false = ส่งเฉพาะชื่อหมวดและวิธี)
 * @param maxTokens           จำนวน token สูงสุดของคำตอบ
 */
public record LlmSettings(String model, Duration timeout, int maxRetries, boolean sendProblemDetails, int maxTokens) {
}
