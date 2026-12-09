package car.infrastructure.store;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.logging.Logger;
import java.util.stream.Stream;

/**
 * อ่าน/เขียนไฟล์ snapshot: เขียนแบบ atomic (ไฟล์ชั่วคราวแล้ว move ทับ), สำรองไฟล์เดิมก่อนเขียนทับ
 * (เก็บล่าสุด N ชุด) และ migrate ไฟล์เวอร์ชันเก่าตอนอ่าน.
 */
public class SnapshotFile implements SnapshotStorage {

    private static final Logger LOG = Logger.getLogger(SnapshotFile.class.getName());
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss-SSS");

    private final Path file;
    private final Path backupDir;
    private final int backupCount;
    private final JsonMapper mapper;
    private final Clock clock;

    /**
     * สร้างตัวจัดการไฟล์.
     *
     * @param file        ไฟล์ข้อมูล
     * @param backupCount จำนวนไฟล์สำรองที่เก็บ
     * @param mapper      JsonMapper
     * @param clock       นาฬิกา (ใช้ตั้งชื่อไฟล์สำรอง)
     */
    public SnapshotFile(Path file, int backupCount, JsonMapper mapper, Clock clock) {
        this.file = file.toAbsolutePath().normalize();
        this.backupDir = this.file.resolveSibling("backups");
        this.backupCount = Math.max(1, backupCount);
        this.mapper = mapper;
        this.clock = clock;
    }

    /**
     * ผลการอ่านไฟล์.
     *
     * @param snapshot ข้อมูล (เป็นเวอร์ชันปัจจุบันแล้ว)
     * @param migrated ไฟล์เดิมเป็นเวอร์ชันเก่าและถูก migrate หรือไม่
     */
    public record Loaded(Snapshot snapshot, boolean migrated) {
    }

    /**
     * อ่านไฟล์ (ถ้ามี) และ migrate เป็นเวอร์ชันปัจจุบัน.
     *
     * @return ผลการอ่าน (ว่างถ้ายังไม่มีไฟล์)
     */
    public Optional<Loaded> read() {
        // Step 1: ยังไม่มีไฟล์
        if (!Files.exists(file)) {
            return Optional.empty();
        }
        try {
            // Step 2: อ่านเป็น JSON tree แล้ว migrate
            JsonNode tree = mapper.readTree(file.toFile());
            if (!(tree instanceof ObjectNode obj)) {
                throw new IllegalStateException("ไฟล์ข้อมูลไม่ใช่ JSON object: " + file);
            }
            SnapshotMigrator.Result r = SnapshotMigrator.migrate(obj);
            if (!r.applied().isEmpty()) {
                // Step 3: สำรองไฟล์เวอร์ชันเก่าไว้ก่อนเขียนใหม่ภายหลัง
                LOG.info(() -> "Migrated data file from schemaVersion " + r.fromVersion() + " " + r.applied());
                backup("migrate-v" + r.fromVersion());
            }
            // Step 4: แปลงเป็นอ็อบเจกต์
            return Optional.of(new Loaded(mapper.treeToValue(r.root(), Snapshot.class), !r.applied().isEmpty()));
        } catch (tools.jackson.core.JacksonException e) {
            throw new IllegalStateException("อ่านไฟล์ข้อมูลไม่ได้ (" + file + "): " + e.getOriginalMessage(), e);
        }
    }

    /**
     * เขียน snapshot แบบ atomic พร้อมสำรองไฟล์เดิม.
     *
     * @param snapshot ข้อมูล
     */
    public void write(Snapshot snapshot) {
        try {
            // Step 1: เตรียมโฟลเดอร์
            Files.createDirectories(file.getParent());
            // Step 2: สำรองไฟล์เดิมก่อนเขียนทับ
            backup(null);
            // Step 3: เขียนไฟล์ชั่วคราวในโฟลเดอร์เดียวกันแล้ว move ทับ (atomic)
            Path tmp = Files.createTempFile(file.getParent(), file.getFileName().toString(), ".tmp");
            try {
                mapper.writeValue(tmp.toFile(), snapshot);
                try {
                    Files.move(tmp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                } catch (AtomicMoveNotSupportedException e) {
                    Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
                }
            } finally {
                Files.deleteIfExists(tmp);
            }
        } catch (IOException e) {
            throw new UncheckedIOException("บันทึกไฟล์ข้อมูลไม่ได้: " + file, e);
        }
    }

    /**
     * สำรองไฟล์ปัจจุบัน (ถ้ามี) แล้วลบไฟล์สำรองเก่าให้เหลือ N ชุด.
     *
     * @param tag ป้ายเพิ่มในชื่อไฟล์ (อาจเป็น null)
     * @return ชื่อไฟล์สำรอง หรือ null ถ้ายังไม่มีไฟล์เดิม
     */
    public String backup(String tag) {
        if (!Files.exists(file)) {
            return null;
        }
        try {
            // Step 1: คัดลอกไฟล์เดิมเป็นไฟล์สำรองที่มี timestamp
            Files.createDirectories(backupDir);
            String base = file.getFileName().toString().replaceFirst("\\.json$", "");
            String name = base + "-" + LocalDateTime.now(clock).format(STAMP) + (tag == null ? "" : "-" + tag) + ".json";
            Path target = backupDir.resolve(name);
            int i = 1;
            while (Files.exists(target)) {
                target = backupDir.resolve(name.replace(".json", "-" + i++ + ".json"));
            }
            Files.copy(file, target, StandardCopyOption.REPLACE_EXISTING);
            // Step 2: เก็บเฉพาะ N ชุดล่าสุด
            prune(base);
            return target.getFileName().toString();
        } catch (IOException e) {
            throw new UncheckedIOException("สำรองไฟล์ข้อมูลไม่ได้: " + file, e);
        }
    }

    /**
     * ลบไฟล์สำรองเก่าให้เหลือ N ชุดล่าสุด (เรียงตามชื่อซึ่งมี timestamp).
     *
     * @param base ชื่อฐานของไฟล์
     * @throws IOException ถ้าลบไม่ได้
     */
    private void prune(String base) throws IOException {
        try (Stream<Path> s = Files.list(backupDir)) {
            List<Path> all = s.filter(p -> p.getFileName().toString().startsWith(base + "-") && p.toString().endsWith(".json"))
                    .sorted().toList();
            for (int i = 0; i < all.size() - backupCount; i++) {
                Files.deleteIfExists(all.get(i));
            }
        }
    }

    /**
     * รายชื่อไฟล์สำรองปัจจุบัน.
     *
     * @return ชื่อไฟล์เรียงจากเก่าไปใหม่
     */
    public List<String> listBackups() {
        if (!Files.isDirectory(backupDir)) {
            return List.of();
        }
        try (Stream<Path> s = Files.list(backupDir)) {
            return s.map(p -> p.getFileName().toString()).filter(n -> n.endsWith(".json")).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * ที่อยู่ไฟล์ข้อมูล.
     *
     * @return path
     */
    public Path path() {
        return file;
    }
}
