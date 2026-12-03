package car.infrastructure.llm;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบ {@link JdkHttpLlmTransport} กับ HTTP server จำลองใน JDK (ไม่เรียก API จริง).
 */
class JdkHttpLlmTransportTest {

    private HttpServer server;
    private final AtomicInteger status = new AtomicInteger(200);
    private final AtomicReference<String> apiKey = new AtomicReference<>();
    private final AtomicReference<String> version = new AtomicReference<>();
    private final AtomicReference<String> body = new AtomicReference<>();

    /**
     * เปิด server จำลองบนพอร์ตสุ่ม.
     *
     * @throws Exception เมื่อเปิด server ไม่ได้
     */
    @BeforeEach
    void start() throws Exception {
        // Step 1: handler เก็บ header/body แล้วตอบตามสถานะที่ตั้ง
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/messages", ex -> {
            apiKey.set(ex.getRequestHeaders().getFirst("x-api-key"));
            version.set(ex.getRequestHeaders().getFirst("anthropic-version"));
            body.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] out = "{\"ok\":true}".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status.get(), out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
    }

    /** ปิด server. */
    @AfterEach
    void stop() {
        server.stop(0);
    }

    private JdkHttpLlmTransport transport() {
        URI uri = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v1/messages");
        return new JdkHttpLlmTransport(HttpClient.newHttpClient(), uri, "test-key");
    }

    @Test
    @DisplayName("ส่ง header x-api-key / anthropic-version และคืน body เมื่อ 200")
    void sendsHeaders() {
        // Step 1: ส่งคำขอ
        String res = transport().send("{\"model\":\"m\"}", Duration.ofSeconds(5));
        // Step 2: ตรวจ
        assertEquals("{\"ok\":true}", res);
        assertEquals("test-key", apiKey.get());
        assertEquals(JdkHttpLlmTransport.API_VERSION, version.get());
        assertEquals("{\"model\":\"m\"}", body.get());
    }

    @Test
    @DisplayName("429/5xx ลองใหม่ได้, 400 ไม่ลองใหม่ และข้อความไม่แนบเนื้อหาคำตอบ")
    void classifiesErrors() {
        // Step 1: 429
        status.set(429);
        var e429 = assertThrows(LlmTransport.LlmTransportException.class, () -> transport().send("{}", Duration.ofSeconds(5)));
        assertTrue(e429.retryable());
        // Step 2: 400
        status.set(400);
        var e400 = assertThrows(LlmTransport.LlmTransportException.class, () -> transport().send("{}", Duration.ofSeconds(5)));
        assertFalse(e400.retryable());
        assertFalse(e400.getMessage().contains("ok"));
        // Step 3: 503
        assertTrue(JdkHttpLlmTransport.isRetryable(503));
    }

    @Test
    @DisplayName("ไม่มี API key → สร้างไม่ได้")
    void requiresKey() {
        assertThrows(IllegalArgumentException.class,
                () -> new JdkHttpLlmTransport(HttpClient.newHttpClient(), JdkHttpLlmTransport.DEFAULT_ENDPOINT, " "));
    }
}
