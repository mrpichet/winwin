package car.infrastructure.store;

import car.domain.flow.CarFlow;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

/** Reads and maintains the legacy snapshot row for migration and recovery only. */
@Repository
public class JdbcSnapshotStorage implements SnapshotStorage {
    private static final long ROW_ID = 1L;

    private final JdbcTemplate jdbc;
    private final JsonMapper mapper;
    private final Clock clock;
    private final SnapshotFile legacyFile;

    public JdbcSnapshotStorage(JdbcTemplate jdbc, Clock clock,
                               @Value("${car.data.file:./data/car-data.json}") String legacyPath,
                               @Value("${car.data.backup-count:10}") int backupCount) {
        this.jdbc = jdbc;
        this.mapper = JsonMappers.snapshotMapper();
        this.clock = clock;
        this.legacyFile = new SnapshotFile(java.nio.file.Path.of(legacyPath).toAbsolutePath(), backupCount,
                JsonMappers.snapshotMapper(), clock);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<SnapshotFile.Loaded> read() {
        Optional<SnapshotFile.Loaded> stored = jdbc.query(
                        "SELECT payload FROM car_snapshot WHERE id = ?",
                        (rs, rowNum) -> new SnapshotFile.Loaded(mapper.readValue(rs.getString(1), Snapshot.class), false),
                        ROW_ID)
                .stream().findFirst();
        if (stored.isPresent()) return stored;
        // Import a previous JSON snapshot once. The repository persists it to the configured database during startup.
        return legacyFile.read().map(loaded -> new SnapshotFile.Loaded(loaded.snapshot(), true));
    }

    @Override
    @Transactional
    public void write(Snapshot snapshot) {
        List<String> existing = jdbc.query("SELECT payload FROM car_snapshot WHERE id = ?",
                (rs, rowNum) -> rs.getString(1), ROW_ID);
        // Keep the imported snapshot copy unchanged; relational tables are authoritative for CAR Flow writes.
        List<CarFlow> retainedFlows = existing.stream()
                .findFirst()
                .map(payload -> mapper.readValue(payload, Snapshot.class).flows())
                .orElse(snapshot.flows());
        Snapshot stamped = new Snapshot(Snapshot.CURRENT_SCHEMA_VERSION, OffsetDateTime.now(clock), snapshot.settings(),
                snapshot.cars(), snapshot.auditLog(), retainedFlows, snapshot.problemRecords());
        String payload = mapper.writeValueAsString(stamped);
        int updated = jdbc.update("UPDATE car_snapshot SET payload = ? WHERE id = ?", payload, ROW_ID);
        if (updated == 0) jdbc.update("INSERT INTO car_snapshot (id, payload) VALUES (?, ?)", ROW_ID, payload);
    }

    @Override
    public String backup(String reason) {
        return legacyFile.backup(reason);
    }
}
