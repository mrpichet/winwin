package car.infrastructure.llm;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Objects;

/**
 * ส่งคำขอ Claude Messages API ด้วย {@link HttpClient} ของ JDK (ไม่เพิ่ม dependency).
 * <p>
 * API key อ่านจาก environment (ไม่บันทึกลงไฟล์ข้อมูล ไม่เขียนลง log) และข้อความผิดพลาดไม่แนบเนื้อหาคำตอบ
 * เพื่อไม่ให้ข้อมูลปัญหาหลุดไปใน log. สถานะ 408/409/429/5xx และ timeout ถือว่าลองใหม่ได้.
 */
public final class JdkHttpLlmTransport implements LlmTransport {

    /** endpoint มาตรฐานของ Messages API */
    public static final URI DEFAULT_ENDPOINT = URI.create("https://api.anthropic.com/v1/messages");
    /** เวอร์ชันของ API ที่ใช้ (header anthropic-version) */
    public static final String API_VERSION = "2026-10-21";

    private final HttpClient client;
    private final URI endpoint;
    private final String apiKey;

    /**
     * สร้าง transport.
     *
     * @param client   HTTP client
     * @param endpoint ปลายทาง
     * @param apiKey   API key (ห้ามว่าง)
     */
    public JdkHttpLlmTransport(HttpClient client, URI endpoint, String apiKey) {
        // Step 1: ตรวจค่าบังคับ
        this.client = Objects.requireNonNull(client, "client");
        this.endpoint = Objects.requireNonNull(endpoint, "endpoint");
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalArgumentException("API key is required");
        }
        this.apiKey = apiKey;
    }

    /**
     * {@inheritDoc}
     */
    @Override
    public String send(String requestJson, Duration timeout) {
        // Step 1: สร้างคำขอพร้อม header ที่จำเป็น
        HttpRequest request = HttpRequest.newBuilder(endpoint)
                .timeout(timeout)
                .header("x-api-key", apiKey)
                .header("anthropic-version", API_VERSION)
                .header("content-type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(requestJson, StandardCharsets.UTF_8))
                .build();
        // Step 2: ส่งและแปลงข้อผิดพลาดของเครือข่ายเป็น LlmTransportException
        HttpResponse<String> response;
        try {
            response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (HttpTimeoutException e) {
            throw new LlmTransportException("LLM request timed out", true, e);
        } catch (IOException e) {
            throw new LlmTransportException("LLM request failed: " + e.getClass().getSimpleName(), true, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LlmTransportException("LLM request interrupted", false, e);
        }
        // Step 3: สถานะไม่สำเร็จ → แยกว่าลองใหม่ได้หรือไม่ (ไม่แนบ body ลงข้อความ)
        int status = response.statusCode();
        if (status / 100 != 2) {
            throw new LlmTransportException("LLM returned HTTP " + status, isRetryable(status), null);
        }
        return response.body();
    }

    /**
     * สถานะที่ควรลองใหม่.
     *
     * @param status HTTP status
     * @return true ถ้าลองใหม่ได้
     */
    static boolean isRetryable(int status) {
        // Step 1: rate limit, timeout, conflict ชั่วคราว และข้อผิดพลาดฝั่ง server
        return status == 408 || status == 409 || status == 429 || status >= 500;
    }
}
