package car.api;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * ทดสอบสัญญา REST API ด้วย MockMvc: รูปแบบ ProblemDetail (400/404/409/422), CSRF และ security headers.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiContractTest {

    private static final MediaType PROBLEM = MediaType.APPLICATION_PROBLEM_JSON;

    @Autowired
    private MockMvc mvc;

    private MockHttpSession session;

    /**
     * ใช้ไฟล์ข้อมูลชั่วคราวแยกจากเครื่องผู้พัฒนา.
     *
     * @param registry registry ของ property
     * @throws Exception เมื่อสร้างโฟลเดอร์ไม่ได้
     */
    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) throws Exception {
        // Step 1: โฟลเดอร์ชั่วคราว
        Path dir = Files.createTempDirectory("car-api-test");
        registry.add("car.data.file", () -> dir.resolve("data.json").toString());
    }

    /**
     * รีเซ็ตข้อมูลและเลือกผู้กระทำเป็น EPG ก่อนทุกการทดสอบ.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @BeforeEach
    void setUp() throws Exception {
        // Step 1: session ใหม่ เลือกผู้ใช้
        session = new MockHttpSession();
        actor("u-prasert");
        // Step 2: รีเซ็ตเป็น seed เพื่อให้แต่ละการทดสอบเป็นอิสระ
        mvc.perform(post("/api/v1/seed/reset").session(session).with(csrf())).andExpect(status().isOk());
    }

    /**
     * เลือกผู้กระทำใน session.
     *
     * @param userId id ผู้ใช้
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    private void actor(String userId) throws Exception {
        // Step 1: PUT /session/actor
        mvc.perform(put("/api/v1/session/actor").session(session).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":\"" + userId + "\"}"))
                .andExpect(status().isOk());
    }

    /**
     * สร้างคำขอ JSON พร้อม session และ CSRF.
     *
     * @param builder ตัวสร้างคำขอ
     * @param json    body
     * @return ตัวสร้างคำขอ
     */
    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder builder, String json) {
        // Step 1: ใส่ส่วนประกอบมาตรฐาน
        return builder.session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json);
    }

    /**
     * 400: ขาด version → errors[].field.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("400 ProblemDetail พร้อม errors[]")
    void badRequest() throws Exception {
        // Step 1: ไม่ส่ง version
        mvc.perform(json(post("/api/v1/cars/car-0001/transitions"), "{\"target\":\"ANALYZING\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Content-Type", startsWith("application/problem+json")))
                .andExpect(jsonPath("$.code").value("validation"))
                .andExpect(jsonPath("$.errors[0].field").value("version"));
        // Step 2: JSON เสีย
        mvc.perform(json(post("/api/v1/cars/car-0001/transitions"), "{\"version\":"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("malformed"));
        // Step 3: ลิงก์ไม่ปลอดภัยถูกปฏิเสธที่ domain
        mvc.perform(json(post("/api/v1/cars/car-0001/evidence"),
                        "{\"version\":1,\"evidence\":{\"title\":\"x\",\"url\":\"javascript:alert(1)\"}}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").exists());
    }

    /**
     * 404: CAR ไม่มี และเส้นทาง API ไม่มี (ไม่ fallback ไป SPA).
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("404 ProblemDetail (รวมเส้นทาง /api ที่ไม่มี)")
    void notFound() throws Exception {
        // Step 1: CAR ไม่มี
        mvc.perform(get("/api/v1/cars/none").session(session))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("not-found"));
        // Step 2: เส้นทางไม่มี
        mvc.perform(get("/api/v1/unknown-endpoint").session(session))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.status").value(404));
    }

    /**
     * 409: version เก่า → currentVersion.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("409 ProblemDetail พร้อม currentVersion")
    void conflict() throws Exception {
        // Step 1: ส่ง version ผิด
        mvc.perform(json(put("/api/v1/cars/car-0001/lessons"), "{\"version\":999,\"lessons\":\"x\"}"))
                .andExpect(status().isConflict())
                .andExpect(content -> org.junit.jupiter.api.Assertions.assertTrue(
                        content.getResponse().getContentType().startsWith(PROBLEM.toString())))
                .andExpect(jsonPath("$.code").value("version-conflict"))
                .andExpect(jsonPath("$.currentVersion").value(1));
    }

    /**
     * 422: ผิดกฎธุรกิจ → blockers[] ภาษาไทย.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("422 ProblemDetail พร้อม blockers[]")
    void unprocessable() throws Exception {
        // Step 1: TRIAGED → CLOSED ไม่อยู่ในตาราง
        mvc.perform(json(post("/api/v1/cars/car-0001/transitions"), "{\"version\":1,\"target\":\"CLOSED\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("business-rule"))
                .andExpect(jsonPath("$.blockers[0]").value(containsString("ไม่อนุญาตให้ย้าย")));
        // Step 2: ผู้รายงาน Reject ไม่ได้
        actor("u-somchai");
        mvc.perform(json(post("/api/v1/cars/car-0001/transitions"),
                        "{\"version\":1,\"target\":\"REJECTED\",\"reason\":\"ซ้ำ\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.blockers", hasItem(containsString("ผู้ทบทวน"))));
    }

    /**
     * ไม่มี CSRF token → 403; GET /session ออก cookie XSRF-TOKEN.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("ไม่มี CSRF token ถูกปฏิเสธ (403)")
    void csrfRequired() throws Exception {
        // Step 1: POST ไม่มี token
        mvc.perform(post("/api/v1/cars/car-0001/transitions").session(session)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1,\"target\":\"ANALYZING\"}"))
                .andExpect(status().isForbidden());
        // Step 2: token ผิดก็ถูกปฏิเสธ
        mvc.perform(post("/api/v1/cars/car-0001/transitions").session(session).with(csrf().useInvalidToken())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1,\"target\":\"ANALYZING\"}"))
                .andExpect(status().isForbidden());
    }

    /**
     * security headers ครบ และ actuator เปิดเฉพาะ health.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("Security headers และ actuator เฉพาะ health")
    void securityHeaders() throws Exception {
        // Step 1: header ของคำตอบ API
        mvc.perform(get("/api/v1/approvals").session(session))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Security-Policy", containsString("script-src 'self'")))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Referrer-Policy", "same-origin"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        // Step 2: actuator
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mvc.perform(get("/actuator/env")).andExpect(status().isNotFound());
    }

    /**
     * Dashboard ถูกถอดออกแล้ว: endpoint เดิมต้องไม่มีอยู่.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("GET /api/v1/dashboard ถูกถอดออก (404)")
    void dashboardRemoved() throws Exception {
        mvc.perform(get("/api/v1/dashboard").session(session)).andExpect(status().isNotFound());
    }

    /**
     * Pareto ผ่าน API ตรงตามข้อกำหนด 54/3/1.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("GET pareto: 93.10/98.28/100.00")
    void pareto() throws Exception {
        // Step 1: อ่าน Pareto ของ car-0001
        mvc.perform(get("/api/v1/cars/car-0001/pareto").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0].cumulative").value(54))
                .andExpect(jsonPath("$.rows[1].cumulative").value(57))
                .andExpect(jsonPath("$.rows[2].cumulative").value(58))
                .andExpect(jsonPath("$.rows[0].cumulativePercent").value(93.10))
                .andExpect(jsonPath("$.rows[1].cumulativePercent").value(98.28))
                .andExpect(jsonPath("$.rows[2].cumulativePercent").value(100.00));
    }

    /**
     * ส่งออก CSV: content type และชื่อไฟล์.
     *
     * @throws Exception เมื่อคำขอผิดพลาด
     */
    @Test
    @DisplayName("ส่งออก CSV")
    void exportCsv() throws Exception {
        // Step 1: รายงาน cars
        mvc.perform(get("/api/v1/reports/export").param("type", "cars").session(session))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", startsWith("text/csv")))
                .andExpect(header().string("Content-Disposition", containsString("car-report-cars.csv")));
        // Step 2: ชนิดไม่ถูกต้อง
        mvc.perform(get("/api/v1/reports/export").param("type", "secret").session(session))
                .andExpect(status().isBadRequest());
    }
}
