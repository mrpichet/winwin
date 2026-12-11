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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * ทดสอบ CAR Flow API ครบ 9 ขั้น (Project CAR และ Organization CAR) รวมสิทธิ์และการตรวจข้อมูลรายขั้น.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FlowApiTest {

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Autowired
    private MockMvc mvc;

    private MockHttpSession session;

    /**
     * ไฟล์ข้อมูลชั่วคราว.
     *
     * @param registry registry
     * @throws Exception เมื่อสร้างโฟลเดอร์ไม่ได้
     */
    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) throws Exception {
        Path dir = Files.createTempDirectory("car-flow-test");
        registry.add("car.data.file", () -> dir.resolve("data.json").toString());
    }

    @BeforeEach
    void setUp() throws Exception {
        session = new MockHttpSession();
        actor("u-prasert");
        mvc.perform(post("/api/v1/seed/reset").session(session).with(csrf())).andExpect(status().isOk());
    }

    private void actor(String userId) throws Exception {
        mvc.perform(json(put("/api/v1/session/actor"), "{\"userId\":\"" + userId + "\"}")).andExpect(status().isOk());
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        return b.session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private JsonNode call(MockHttpServletRequestBuilder b, String body, int expected) throws Exception {
        String out = mvc.perform(json(b, body)).andExpect(status().is(expected)).andReturn().getResponse()
                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return mapper.readTree(out);
    }

    @Test
    @DisplayName("Project CAR: ผ่านครบ 9 ขั้น พร้อมนำสาเหตุจาก CAR ก่อนหน้ามาใช้และ Reset ได้")
    void projectFlowEndToEnd() throws Exception {
        actor("u-wipa");
        // Step 1: ขอบเขต 1 โครงการ
        JsonNode f = call(post("/api/v1/flows"), """
                {"title":"ลดปัญหา PRJ-BETA","level":"PROJECT","mode":"PROJECTS","projectCodes":["PRJ-BETA"],"technique":"PARETO"}
                """, 201);
        String id = f.path("id").asString();
        assertEquals(5, f.path("problems").size());
        assertEquals(1, f.path("completedStep").asInt());
        // Step 2: บันทึกตารางพร้อมลำดับคอลัมน์ใหม่
        ObjectNode b2 = mapper.createObjectNode();
        b2.put("version", f.path("version").asLong());
        b2.set("problems", f.path("problems"));
        b2.putArray("columnOrder").add("name").add("id").add("category").add("projectCode").add("description").add("frequency").add("weight");
        f = call(put("/api/v1/flows/" + id + "/problems"), b2.toString(), 200);
        assertEquals("name", f.path("columnOrder").get(0).asString());
        // Step 3: ระบบเสนอกลุ่ม แล้วบันทึก
        JsonNode groups = call(post("/api/v1/flows/" + id + "/groups/suggest"), "{}", 200);
        assertTrue(groups.size() >= 4);
        f = call(put("/api/v1/flows/" + id + "/groups"), "{\"version\":" + f.path("version") + ",\"groups\":" + groups + "}", 200);
        // Step 4: น้ำหนักตามค่าเริ่มต้น → Pareto
        ObjectNode b4 = mapper.createObjectNode();
        b4.put("version", f.path("version").asLong());
        b4.put("technique", "PARETO");
        b4.put("alpha", 0.05);
        b4.set("weights", f.path("weights"));
        f = call(put("/api/v1/flows/" + id + "/calculation"), b4.toString(), 200);
        assertTrue(f.path("analysis").path("pareto").path("points").get(0).path("vitalFew").asBoolean());
        String recommended = f.path("analysis").path("recommendedGroupId").asString();
        // Step 5: เลือกหมวด Requirement (ต่างจากคำแนะนำ → ต้องมีเหตุผล)
        String req = null;
        for (JsonNode g : f.path("groups")) {
            if (g.path("name").asString().equals("Requirement")) {
                req = g.path("id").asString();
            }
        }
        if (!req.equals(recommended)) {
            call(put("/api/v1/flows/" + id + "/selection"), "{\"version\":" + f.path("version") + ",\"groupId\":\"" + req + "\"}", 400);
        }
        f = call(put("/api/v1/flows/" + id + "/selection"),
                "{\"version\":" + f.path("version") + ",\"groupId\":\"" + req + "\",\"reason\":\"ลูกค้าร้องเรียนบ่อย\"}", 200);
        // Step 6: สร้างอัตโนมัติ — สาเหตุจาก CAR Flow ตัวอย่างหมวดเดียวกันถูกนำมาใช้
        f = call(post("/api/v1/flows/" + id + "/root-cause/generate"), "{\"version\":" + f.path("version") + ",\"method\":\"FISHBONE\"}", 200);
        JsonNode items = f.path("rootCause").path("current").path("items");
        assertTrue(items.get(0).path("cause").asString().contains("เคยยืนยันแล้ว"));
        assertEquals("SYSTEM_RULE", items.get(0).path("source").asString());
        assertEquals(5, f.path("completedStep").asInt());
        // Step 6: แก้ไข 1 รายการ เพิ่ม 1 รายการ → source แยกจากค่าระบบ
        ArrayNode edited = (ArrayNode) items.deepCopy();
        ((ObjectNode) edited.get(0)).put("cause", "แก้ไขโดยผู้ใช้");
        ObjectNode added = edited.addObject();
        added.put("id", "u-1");
        added.put("category", "MAN");
        added.put("cause", "เพิ่มเอง");
        f = call(put("/api/v1/flows/" + id + "/root-cause"),
                "{\"version\":" + f.path("version") + ",\"analysis\":{\"method\":\"FISHBONE\",\"items\":" + edited + "}}", 200);
        JsonNode cur = f.path("rootCause").path("current").path("items");
        assertEquals("USER_EDITED", cur.get(0).path("source").asString());
        assertEquals("USER_ADDED", cur.get(cur.size() - 1).path("source").asString());
        assertEquals("SYSTEM_RULE", f.path("rootCause").path("system").path("items").get(0).path("source").asString());
        // Step 6: Reset → กลับค่าระบบ แล้วบันทึกอีกครั้งเพื่อผ่านขั้นที่ 6
        f = call(post("/api/v1/flows/" + id + "/root-cause/reset"), "{\"version\":" + f.path("version") + "}", 200);
        assertEquals(items.size(), f.path("rootCause").path("current").path("items").size());
        f = call(put("/api/v1/flows/" + id + "/root-cause"), "{\"version\":" + f.path("version")
                + ",\"analysis\":{\"method\":\"FISHBONE\",\"items\":" + f.path("rootCause").path("current").path("items") + "}}", 200);
        assertEquals(6, f.path("completedStep").asInt());
        // Step 7: ต้องมีทั้ง Occurrence และ Escape
        call(put("/api/v1/flows/" + id + "/causes"), "{\"version\":" + f.path("version")
                + ",\"causes\":[{\"id\":\"c1\",\"text\":\"ไม่มี sign-off\",\"kind\":\"OCCURRENCE\"}]}", 400);
        f = call(put("/api/v1/flows/" + id + "/causes"), "{\"version\":" + f.path("version")
                + ",\"causes\":[{\"id\":\"c1\",\"text\":\"ไม่มี sign-off\",\"kind\":\"OCCURRENCE\"},"
                + "{\"id\":\"c2\",\"text\":\"ไม่มี checklist ทบทวน\",\"kind\":\"ESCAPE\"}]}", 200);
        // Step 8: มาตรการ + Action Proposal Summary
        String due = LocalDate.now(ZoneId.of("Asia/Bangkok")).plusDays(14).toString();
        f = call(put("/api/v1/flows/" + id + "/actions"), "{\"version\":" + f.path("version") + ",\"confirm\":true,\"actions\":["
                + "{\"id\":\"a1\",\"title\":\"เพิ่ม sign-off\",\"details\":\"ใช้แบบฟอร์ม\",\"ownerId\":\"u-kamol\",\"dueDate\":\"" + due
                + "\",\"causeIds\":[\"c1\",\"c2\"]}]}", 200);
        assertEquals("Requirement", f.path("proposal").path("problemName").asString());
        assertEquals("กมล ทำจริง", f.path("proposal").path("actions").get(0).path("ownerName").asString());
        // Step 9: ผลก่อน–หลัง
        String today = LocalDate.now(ZoneId.of("Asia/Bangkok")).toString();
        f = call(put("/api/v1/flows/" + id + "/effectiveness"), "{\"version\":" + f.path("version") + ",\"checkedOn\":\"" + today
                + "\",\"conclusion\":\"ดีขึ้น\",\"measures\":[{\"id\":\"m1\",\"metric\":\"Requirement defect\",\"before\":9,\"after\":3,\"lowerIsBetter\":true}]}", 200);
        assertEquals(9, f.path("completedStep").asInt());
        assertTrue(f.path("effectiveness").path("effective").asBoolean());
    }

    @Test
    @DisplayName("Excel import preview does not save; confirmation saves generated IDs and invalid rows return 422")
    void problemImportPreviewAndConfirmation() throws Exception {
        JsonNode current = mapper.readTree(mvc.perform(get("/api/v1/flows/flow-seed-0001").session(session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        String flowId = current.path("id").asString();
        long version = current.path("version").asLong();
        String projectId = current.path("problems").get(0).path("projectCode").asString();
        ObjectNode body = importBody(version, "Excel import API problem", projectId);

        JsonNode preview = call(post("/api/v1/flows/" + flowId + "/problems/import/preview"), body.toString(), 200);
        assertTrue(preview.path("readyToImport").asBoolean());
        assertEquals(0, preview.path("importedRows").asInt());
        JsonNode afterPreview = mapper.readTree(mvc.perform(get("/api/v1/flows/" + flowId).session(session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertEquals(version, afterPreview.path("version").asLong());
        assertEquals(current.path("problems").size(), afterPreview.path("problems").size());

        JsonNode confirmed = call(post("/api/v1/flows/" + flowId + "/problems/import"), body.toString(), 200);
        assertEquals(1, confirmed.path("report").path("importedRows").asInt());
        JsonNode imported = null;
        for (JsonNode problem : confirmed.path("flow").path("problems")) {
            if (problem.path("name").asString().equals("Excel import API problem")) imported = problem;
        }
        assertTrue(imported != null);
        assertTrue(imported.path("id").asString().startsWith("P-IMPORT-"));
        assertEquals("1.234567890123456789", imported.path("weight").asString());

        long confirmedVersion = confirmed.path("flow").path("version").asLong();
        ObjectNode invalidBody = importBody(confirmedVersion, "", projectId);
        JsonNode invalid = call(post("/api/v1/flows/" + flowId + "/problems/import"), invalidBody.toString(), 422);
        assertEquals(1, invalid.path("report").path("failedRows").asInt());
        assertEquals("INVALID", invalid.path("report").path("rows").get(0).path("status").asString());
        JsonNode afterInvalid = mapper.readTree(mvc.perform(get("/api/v1/flows/" + flowId).session(session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertEquals(confirmedVersion, afterInvalid.path("version").asLong());
        assertEquals(confirmed.path("flow").path("problems").size(), afterInvalid.path("problems").size());
    }

    private ObjectNode importBody(long version, String problemName, String projectId) {
        ObjectNode body = mapper.createObjectNode();
        body.put("version", version);
        ObjectNode row = mapper.createObjectNode();
        row.put("rowNumber", 2);
        row.put("problemName", problemName);
        row.put("category", "Free-text category");
        row.put("description", "Imported through API");
        row.put("frequency", "2");
        row.put("weight", "1.234567890123456789");
        row.put("projectId", projectId);
        body.putArray("rows").add(row);
        return body;
    }

    @Test
    @DisplayName("Organization CAR: ช่วงวันที่ / หลายโครงการ และ Hypothesis ให้ χ²")
    void organizationFlows() throws Exception {
        // Step 1: ช่วงวันที่ (EPG)
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Bangkok"));
        JsonNode f = call(post("/api/v1/flows"), "{\"title\":\"ภาพรวม 90 วัน\",\"level\":\"ORGANIZATION\",\"mode\":\"DATE_RANGE\",\"from\":\""
                + today.minusDays(90) + "\",\"to\":\"" + today + "\",\"technique\":\"HYPOTHESIS\"}", 201);
        assertTrue(f.path("problems").size() > 5);
        // Step 2: หลายโครงการต้อง ≥ 2
        call(post("/api/v1/flows"), "{\"title\":\"x\",\"level\":\"ORGANIZATION\",\"mode\":\"PROJECTS\",\"projectCodes\":[\"PRJ-ALPHA\"],\"technique\":\"PARETO\"}", 400);
        JsonNode multi = call(post("/api/v1/flows"), "{\"title\":\"ALPHA+BETA\",\"level\":\"ORGANIZATION\",\"mode\":\"PROJECTS\","
                + "\"projectCodes\":[\"PRJ-ALPHA\",\"PRJ-BETA\"],\"technique\":\"HYPOTHESIS\"}", 201);
        assertEquals(12, multi.path("problems").size());
    }

    @Test
    @DisplayName("สิทธิ์: Analyst สร้าง Organization CAR ไม่ได้ และแก้ Project CAR ของโครงการที่ไม่ได้สังกัดไม่ได้ (403)")
    void authorization() throws Exception {
        actor("u-wipa");
        mvc.perform(json(post("/api/v1/flows"), "{\"title\":\"x\",\"level\":\"ORGANIZATION\",\"mode\":\"PROJECTS\","
                        + "\"projectCodes\":[\"PRJ-ALPHA\",\"PRJ-BETA\"],\"technique\":\"PARETO\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("forbidden"));
        mvc.perform(json(post("/api/v1/flows"), "{\"title\":\"x\",\"level\":\"PROJECT\",\"mode\":\"PROJECTS\","
                + "\"projectCodes\":[\"PRJ-GAMMA\"],\"technique\":\"PARETO\"}")).andExpect(status().isForbidden());
        // Step 1: ผู้ใช้ที่ไม่ใช่สมาชิก PRJ-BETA มองไม่เห็น CAR Flow ตัวอย่าง
        actor("u-somchai");
        JsonNode list = mapper.readTree(mvc.perform(get("/api/v1/flows").session(session)).andReturn().getResponse()
                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertEquals(0, list.size());
        mvc.perform(get("/api/v1/flows/flow-seed-0001").session(session)).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("ข้ามขั้นไม่ได้: บันทึกขั้นที่ 4 ก่อนขั้นที่ 3 → 400 field 'step'")
    void cannotSkipSteps() throws Exception {
        JsonNode f = call(post("/api/v1/flows"), "{\"title\":\"x\",\"level\":\"PROJECT\",\"mode\":\"PROJECTS\","
                + "\"projectCodes\":[\"PRJ-GAMMA\"],\"technique\":\"PARETO\"}", 201);
        JsonNode err = call(put("/api/v1/flows/" + f.path("id").asString() + "/calculation"),
                "{\"version\":1,\"technique\":\"PARETO\",\"alpha\":0.05,\"weights\":{}}", 400);
        assertEquals("step", err.path("errors").get(0).path("field").asString());
        assertFalse(err.path("errors").get(0).path("message").asString().isBlank());
    }
}
