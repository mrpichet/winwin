package car.infrastructure.store;

import car.domain.model.Car;
import car.domain.model.CarLevel;
import car.domain.model.CarStatus;
import car.infrastructure.seed.SeedData;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * ทดสอบการเก็บข้อมูล: migration ของ schema, การเขียนแบบ atomic, และการเก็บ backup ล่าสุด N ไฟล์.
 */
class SnapshotStoreTest {

    /** ไฟล์ข้อมูลเวอร์ชัน 1 (ไม่มี schemaVersion, ใช้ owner/problemStatement, causes ระดับ CAR). */
    static final String V1 = """
            {
              "settings": {"version": 1, "users": [], "teams": ["QA"]},
              "cars": [{
                "id": "c1", "carCode": "CAR-OLD-1", "carName": "ข้อมูลเก่า", "owner": "u1",
                "status": "ANALYZING", "version": 3, "createdAt": "2025-01-10T09:00:00+07:00",
                "problemStatement": "ปัญหาเดิม",
                "causes": [{"id": "ca1", "description": "สาเหตุเดิม", "status": "HYPOTHESIS"}],
                "actions": []
              }],
              "auditLog": []
            }
            """;

    private final Clock clock = Clock.fixed(Instant.parse("2026-12-01T03:00:00Z"), ZoneId.of("Asia/Bangkok"));
    private final JsonMapper mapper = JsonMappers.snapshotMapper();

    /**
     * migrate v1 → v4 ทีละขั้น.
     */
    @Test
    @DisplayName("Migration v1 → v4 ย้ายฟิลด์และเติมค่าเริ่มต้น")
    void migratesV1() {
        // Step 1: อ่าน JSON v1 แล้ว migrate
        ObjectNode root = (ObjectNode) mapper.readTree(V1);
        SnapshotMigrator.Result r = SnapshotMigrator.migrate(root);
        // Step 2: ตรวจขั้นที่ทำ
        assertEquals(1, r.fromVersion());
        assertEquals(List.of("v1→v2", "v2→v3", "v3→v4"), r.applied());
        assertEquals(4, root.get("schemaVersion").asInt());
        // Step 3: แปลงเป็น Snapshot ได้และข้อมูลถูกย้าย
        Snapshot s = mapper.treeToValue(root, Snapshot.class);
        Car c = s.cars().getFirst();
        assertEquals("u1", c.getCarOwnerId());
        assertEquals("ปัญหาเดิม", c.getProblemCollection().description());
        assertEquals(CarLevel.PROJECT, c.getCarLevel());
        assertEquals(1, c.getRounds().size());
        assertEquals("ca1", c.getRounds().getFirst().getCauses().getFirst().getId());
        assertTrue(s.settings().getDataTypes().contains("Defect"));
        assertTrue(s.flows().isEmpty());
    }

    /**
     * v3 → v4: ทะเบียนปัญหาสร้างจาก problemCandidates และผู้ใช้มี projects.
     */
    @Test
    @DisplayName("Migration v3 → v4 สร้างทะเบียนปัญหาจาก CAR เดิม")
    void migratesV3ToV4() {
        // Step 1: JSON v3 ที่มี problemCandidates
        String v3 = """
                {"schemaVersion": 3, "settings": {"version": 1, "users": [{"id": "u1", "name": "A", "roles": [], "active": true}]},
                 "cars": [{"id": "c1", "carCode": "CAR-1", "projectCode": "PRJ-A", "createdAt": "2026-10-01T09:00:00+07:00",
                   "rounds": [{"number": 1, "problemCandidates": [
                     {"id": "pc1", "no": 1, "category": "Testing", "description": "Defect หลุด", "frequency": 4, "weight": 2}]}]}],
                 "auditLog": []}
                """;
        ObjectNode root = (ObjectNode) mapper.readTree(v3);
        SnapshotMigrator.Result r = SnapshotMigrator.migrate(root);
        assertEquals(List.of("v3→v4"), r.applied());
        // Step 2: อ่านเป็น Snapshot ได้
        Snapshot s = mapper.treeToValue(root, Snapshot.class);
        assertEquals(1, s.problemRecords().size());
        assertEquals("PRJ-A", s.problemRecords().getFirst().projectCode());
        assertEquals(4, s.problemRecords().getFirst().frequency());
        assertEquals(java.time.LocalDate.of(2026, 10, 1), s.problemRecords().getFirst().occurredOn());
        assertTrue(s.settings().getUsers().getFirst().projects().isEmpty());
    }

    /**
     * เวอร์ชันใหม่กว่าที่รองรับต้องปฏิเสธ.
     */
    @Test
    @DisplayName("schemaVersion ใหม่กว่าที่รองรับ: ปฏิเสธ")
    void rejectsNewerSchema() {
        // Step 1: เวอร์ชัน 99
        ObjectNode root = (ObjectNode) mapper.readTree("{\"schemaVersion\": 99}");
        // Step 2: ตรวจ
        assertThrows(IllegalStateException.class, () -> SnapshotMigrator.migrate(root));
    }

    /**
     * อ่านไฟล์ v1 ผ่าน repository: ต้องสำรองไฟล์เดิมและเขียนกลับเป็นเวอร์ชันปัจจุบัน.
     *
     * @param dir โฟลเดอร์ชั่วคราว
     * @throws Exception เมื่อ I/O ผิดพลาด
     */
    @Test
    @DisplayName("โหลดไฟล์เก่า: สำรองไฟล์เดิม แล้วบันทึกเป็น schema ปัจจุบัน")
    void repositoryMigratesFileOnLoad(@TempDir Path dir) throws Exception {
        // Step 1: เขียนไฟล์ v1
        Path data = dir.resolve("car-data.json");
        Files.writeString(data, V1, StandardCharsets.UTF_8);
        SnapshotFile file = new SnapshotFile(data, 5, mapper, clock);
        // Step 2: เปิด repository
        InMemoryCarRepository repo = new InMemoryCarRepository(file, mapper, new SeedData(clock), clock);
        // Step 3: ข้อมูลถูก migrate, มี backup tag migrate และไฟล์ใหม่เป็น v3
        assertEquals("u1", repo.findById("c1").orElseThrow().getCarOwnerId());
        assertTrue(file.listBackups().stream().anyMatch(n -> n.contains("migrate")), file.listBackups().toString());
        assertEquals(Snapshot.CURRENT_SCHEMA_VERSION, mapper.readTree(data.toFile()).get("schemaVersion").asInt());
    }

    /**
     * การเขียนแบบ atomic: ไม่มีไฟล์ชั่วคราวค้าง และอ่านกลับได้ครบ.
     *
     * @param dir โฟลเดอร์ชั่วคราว
     */
    @Test
    @DisplayName("เขียนแบบ atomic (temp → move) และอ่านกลับได้")
    void atomicWrite(@TempDir Path dir) throws Exception {
        // Step 1: เขียน seed
        Path data = dir.resolve("d.json");
        SnapshotFile file = new SnapshotFile(data, 3, mapper, clock);
        Snapshot seed = new SeedData(clock).get();
        file.write(seed);
        // Step 2: ไม่มี temp file ค้างในโฟลเดอร์
        try (var files = Files.list(dir)) {
            assertFalse(files.anyMatch(p -> p.getFileName().toString().contains(".tmp")));
        }
        // Step 3: อ่านกลับได้จำนวน CAR เท่าเดิม
        Optional<SnapshotFile.Loaded> loaded = file.read();
        assertTrue(loaded.isPresent());
        assertFalse(loaded.get().migrated());
        assertEquals(seed.cars().size(), loaded.get().snapshot().cars().size());
    }

    /**
     * เก็บ backup ล่าสุด N ไฟล์.
     *
     * @param dir โฟลเดอร์ชั่วคราว
     * @throws Exception เมื่อ I/O ผิดพลาด
     */
    @Test
    @DisplayName("Backup เก็บล่าสุด N ไฟล์")
    void backupPruning(@TempDir Path dir) throws Exception {
        // Step 1: เขียนหลายครั้ง (แต่ละครั้งสำรองไฟล์ก่อนหน้า) โดยนาฬิกาเดินไปเรื่อย ๆ
        Path data = dir.resolve("d.json");
        Snapshot seed = new SeedData(clock).get();
        for (int i = 0; i < 6; i++) {
            Clock tick = Clock.offset(clock, java.time.Duration.ofSeconds(i));
            new SnapshotFile(data, 3, mapper, tick).write(seed);
        }
        // Step 2: เหลือ backup ไม่เกิน 3
        List<String> backups = new SnapshotFile(data, 3, mapper, clock).listBackups();
        assertEquals(3, backups.size(), backups.toString());
    }

    /**
     * รีเซ็ตเป็น seed ต้องสำรองไฟล์ก่อน.
     *
     * @param dir โฟลเดอร์ชั่วคราว
     */
    @Test
    @DisplayName("Reset: สำรองไฟล์ก่อนแล้วโหลด seed")
    void resetBacksUpFirst(@TempDir Path dir) {
        // Step 1: เปิด repository และลบ CAR ในหน่วยความจำด้วยการแก้สถานะ
        Path data = dir.resolve("d.json");
        SnapshotFile file = new SnapshotFile(data, 5, mapper, clock);
        InMemoryCarRepository repo = new InMemoryCarRepository(file, mapper, new SeedData(clock), clock);
        Car c = repo.findById("car-0008").orElseThrow();
        c.setStatus(CarStatus.SUBMITTED);
        repo.update(c, c.getVersion());
        // Step 2: รีเซ็ต
        String backup = repo.resetToSeed();
        // Step 3: มีไฟล์สำรองชื่อ before-reset และข้อมูลกลับเป็น seed
        assertTrue(backup != null && backup.contains("before-reset"), String.valueOf(backup));
        assertEquals(CarStatus.DRAFT, repo.findById("car-0008").orElseThrow().getStatus());
    }
}
