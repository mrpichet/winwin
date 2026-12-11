package car.api;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.ActiveProfiles;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบผ่าน HTTP จริง (ไม่ใช่ MockMvc): cookie XSRF-TOKEN แบบ cookie-to-header และ session cookie HttpOnly + SameSite=Lax.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class HttpCookieTest {

    @LocalServerPort
    private int port;

    /**
     * ใช้ไฟล์ข้อมูลชั่วคราว.
     *
     * @param registry registry ของ property
     * @throws Exception เมื่อสร้างโฟลเดอร์ไม่ได้
     */
    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) throws Exception {
        // Step 1: โฟลเดอร์ชั่วคราว
        var dir = Files.createTempDirectory("car-http-test");
        registry.add("car.data.file", () -> dir.resolve("data.json").toString());
    }

    /**
     * ค่า cookie จาก header Set-Cookie.
     *
     * @param headers ค่า Set-Cookie ทั้งหมด
     * @param name    ชื่อ cookie
     * @return บรรทัด Set-Cookie ของ cookie นั้น
     */
    private static String setCookie(List<String> headers, String name) {
        // Step 1: หา cookie ตามชื่อ
        return headers.stream().filter(h -> h.startsWith(name + "=")).findFirst().orElse("");
    }

    /**
     * ลำดับการใช้งานจริงของ SPA: GET /session → ได้ XSRF-TOKEN → PUT actor พร้อม header → ได้ session cookie.
     *
     * @throws Exception เมื่อ HTTP ผิดพลาด
     */
    @Test
    @DisplayName("XSRF-TOKEN cookie และ session cookie HttpOnly/SameSite=Lax")
    void cookies() throws Exception {
        // Step 1: GET /session ต้องได้ XSRF-TOKEN (อ่านได้จาก JS จึงไม่ใช่ HttpOnly)
        HttpClient http = HttpClient.newHttpClient();
        String base = "http://localhost:" + port + "/api/v1";
        HttpResponse<String> s = http.send(HttpRequest.newBuilder(URI.create(base + "/session")).build(),
                HttpResponse.BodyHandlers.ofString());
        String xsrf = setCookie(s.headers().allValues("Set-Cookie"), "XSRF-TOKEN");
        assertTrue(!xsrf.isEmpty(), s.headers().allValues("Set-Cookie").toString());
        assertTrue(!xsrf.contains("HttpOnly"));
        String token = xsrf.substring("XSRF-TOKEN=".length(), xsrf.indexOf(';'));
        // Step 2: PUT actor พร้อม cookie + header → 200 และ session cookie มีแฟล็กปลอดภัย
        HttpResponse<String> a = http.send(HttpRequest.newBuilder(URI.create(base + "/session/actor"))
                        .header("Content-Type", "application/json")
                        .header("Cookie", "XSRF-TOKEN=" + token)
                        .header("X-XSRF-TOKEN", token)
                        .PUT(HttpRequest.BodyPublishers.ofString("{\"userId\":\"u-wipa\"}")).build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(200, a.statusCode(), a.body());
        String sessionCookie = setCookie(a.headers().allValues("Set-Cookie"), "CARSESSION");
        assertTrue(sessionCookie.contains("HttpOnly"), sessionCookie);
        assertTrue(sessionCookie.toLowerCase().contains("samesite=lax"), sessionCookie);
        // Step 3: ไม่มี header → 403
        HttpResponse<String> denied = http.send(HttpRequest.newBuilder(URI.create(base + "/session/actor"))
                        .header("Content-Type", "application/json")
                        .header("Cookie", "XSRF-TOKEN=" + token)
                        .PUT(HttpRequest.BodyPublishers.ofString("{\"userId\":\"u-wipa\"}")).build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(403, denied.statusCode());
    }
}
