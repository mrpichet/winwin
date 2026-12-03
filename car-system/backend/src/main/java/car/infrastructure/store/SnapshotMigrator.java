package car.infrastructure.store;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;

/**
 * Migrate ไฟล์ JSON เวอร์ชันเก่าให้เป็น schemaVersion ปัจจุบันทีละขั้น (v1 → v2 → v3) บน JSON tree
 * ก่อนแปลงเป็นอ็อบเจกต์ domain.
 * <ul>
 *   <li>v1 → v2: เปลี่ยนชื่อฟิลด์ {@code owner} เป็น {@code carOwnerId} และย้าย {@code problemStatement}
 *       ไปไว้ที่ {@code problemCollection.description}; ย้าย causes/actions ระดับ CAR เข้า rounds[0]</li>
 *   <li>v2 → v3: เพิ่ม {@code carLevel} (ค่าเริ่มต้น PROJECT), ProblemCandidate/ProblemSelection ในทุกรอบ,
 *       และรายการ Organizational Focus/ประเภทข้อมูลในการตั้งค่า</li>
 * </ul>
 */
public final class SnapshotMigrator {

    /**
     * ผลการ migrate.
     *
     * @param root        JSON tree ที่เป็นเวอร์ชันปัจจุบันแล้ว
     * @param fromVersion เวอร์ชันเดิม
     * @param applied     ขั้นที่ทำ
     */
    public record Result(ObjectNode root, int fromVersion, List<String> applied) {
    }

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private SnapshotMigrator() {
    }

    /**
     * Migrate JSON tree ไปเป็นเวอร์ชันปัจจุบัน.
     *
     * @param root JSON tree ที่อ่านจากไฟล์
     * @return ผลการ migrate
     * @throws IllegalStateException ถ้าไฟล์เป็นเวอร์ชันใหม่กว่าที่โค้ดรู้จัก
     */
    public static Result migrate(ObjectNode root) {
        // Step 1: อ่านเวอร์ชัน (ไฟล์ที่ไม่มี schemaVersion ถือเป็น v1)
        int from = root.has("schemaVersion") ? root.get("schemaVersion").asInt() : 1;
        if (from > Snapshot.CURRENT_SCHEMA_VERSION) {
            throw new IllegalStateException("ไฟล์ข้อมูลเป็น schemaVersion " + from
                    + " ซึ่งใหม่กว่าที่ระบบรองรับ (" + Snapshot.CURRENT_SCHEMA_VERSION + ")");
        }
        List<String> applied = new ArrayList<>();
        int v = from;
        // Step 2: ทำทีละขั้นจนถึงเวอร์ชันปัจจุบัน
        if (v == 1) {
            v1to2(root);
            applied.add("v1→v2");
            v = 2;
        }
        if (v == 2) {
            v2to3(root);
            applied.add("v2→v3");
            v = 3;
        }
        if (v == 3) {
            v3to4(root);
            applied.add("v3→v4");
            v = 4;
        }
        // Step 3: บันทึกเวอร์ชันใหม่
        root.put("schemaVersion", v);
        return new Result(root, from, applied);
    }

    /**
     * v1 → v2.
     *
     * @param root JSON tree
     */
    static void v1to2(ObjectNode root) {
        for (JsonNode n : array(root, "cars")) {
            ObjectNode car = (ObjectNode) n;
            // Step 1: owner → carOwnerId
            if (car.has("owner") && !car.has("carOwnerId")) {
                car.set("carOwnerId", car.get("owner"));
                car.remove("owner");
            }
            // Step 2: problemStatement → problemCollection.description
            ObjectNode pc = car.has("problemCollection") && car.get("problemCollection").isObject()
                    ? (ObjectNode) car.get("problemCollection") : car.putObject("problemCollection");
            if (car.has("problemStatement")) {
                pc.set("description", car.get("problemStatement"));
                car.remove("problemStatement");
            }
            if (!pc.has("dataType")) {
                pc.put("dataType", "Problem");
            }
            // Step 3: causes/actions ระดับ CAR → rounds[0]
            if (!car.has("rounds")) {
                ArrayNode rounds = car.putArray("rounds");
                ObjectNode r1 = rounds.addObject();
                r1.put("number", 1);
                r1.put("openReason", "ย้ายจากข้อมูลเวอร์ชัน 1");
                if (car.has("createdAt")) {
                    r1.set("openedAt", car.get("createdAt"));
                }
                r1.set("causes", car.has("causes") ? car.get("causes") : r1.arrayNode());
                r1.set("actions", car.has("actions") ? car.get("actions") : r1.arrayNode());
                car.remove("causes");
                car.remove("actions");
            }
        }
    }

    /**
     * v2 → v3.
     *
     * @param root JSON tree
     */
    static void v2to3(ObjectNode root) {
        for (JsonNode n : array(root, "cars")) {
            ObjectNode car = (ObjectNode) n;
            // Step 1: ระดับ CAR ค่าเริ่มต้น
            if (!car.has("carLevel") || car.get("carLevel").isNull()) {
                car.put("carLevel", "PROJECT");
            }
            // Step 2: ทุกรอบต้องมี problemCandidates และ selectionHistory
            for (JsonNode r : array(car, "rounds")) {
                ObjectNode round = (ObjectNode) r;
                if (!round.has("problemCandidates")) {
                    round.putArray("problemCandidates");
                }
                if (!round.has("selectionHistory")) {
                    round.putArray("selectionHistory");
                }
                if (!round.has("analyses")) {
                    round.putArray("analyses");
                }
            }
        }
        // Step 3: การตั้งค่าใหม่
        if (root.has("settings") && root.get("settings").isObject()) {
            ObjectNode s = (ObjectNode) root.get("settings");
            if (!s.has("organizationalFocus")) {
                s.putArray("organizationalFocus");
            }
            if (!s.has("dataTypes")) {
                s.putArray("dataTypes").add("Problem").add("Defect");
            }
        }
    }

    /**
     * v3 → v4: เพิ่ม CAR Flow, ทะเบียนปัญหา และโครงการที่ผู้ใช้สังกัด.
     *
     * <p>ทะเบียนปัญหาเริ่มจากปัญหาที่เคยบันทึกใน CAR เดิม (problemCandidates) เพื่อให้นำมาวิเคราะห์ต่อได้ทันที.</p>
     *
     * @param root JSON tree
     */
    static void v3to4(ObjectNode root) {
        // Step 1: รายการใหม่ระดับบนสุด
        if (!root.has("flows")) {
            root.putArray("flows");
        }
        if (!root.has("problemRecords")) {
            ArrayNode records = root.putArray("problemRecords");
            // Step 2: สร้างทะเบียนปัญหาจาก problemCandidates ของ CAR เดิมที่มีโครงการ
            for (JsonNode n : array(root, "cars")) {
                JsonNode project = n.get("projectCode");
                if (project == null || project.isNull() || project.asString().isBlank()) {
                    continue;
                }
                for (JsonNode r : array(n, "rounds")) {
                    for (JsonNode pc : array(r, "problemCandidates")) {
                        ObjectNode rec = records.addObject();
                        rec.put("id", "pr-" + n.path("id").asString() + "-" + pc.path("id").asString());
                        String desc = pc.path("description").asString();
                        rec.put("name", desc.length() > 120 ? desc.substring(0, 120) : desc);
                        rec.set("category", pc.get("category"));
                        rec.set("projectCode", project);
                        rec.put("description", desc);
                        rec.put("frequency", pc.path("frequency").asInt());
                        rec.put("weight", Math.max(1, Math.min(10, pc.path("weight").asDouble(1))));
                        String created = n.path("createdAt").asString();
                        rec.put("occurredOn", created.length() >= 10 ? created.substring(0, 10) : null);
                    }
                }
            }
        }
        // Step 3: ผู้ใช้มีฟิลด์ projects (ว่าง = ยังไม่สังกัดโครงการ)
        if (root.has("settings") && root.get("settings").isObject()) {
            for (JsonNode u : array(root.get("settings"), "users")) {
                if (!u.has("projects")) {
                    ((ObjectNode) u).putArray("projects");
                }
            }
        }
    }

    /**
     * อ่าน array จาก object (ถ้าไม่มีคืน array ว่าง).
     *
     * @param obj  object
     * @param name ชื่อฟิลด์
     * @return array node
     */
    private static Iterable<JsonNode> array(JsonNode obj, String name) {
        JsonNode a = obj.get(name);
        return a != null && a.isArray() ? a : List.of();
    }
}
