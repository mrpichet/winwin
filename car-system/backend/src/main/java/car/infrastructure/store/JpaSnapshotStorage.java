package car.infrastructure.store;

import car.domain.flow.CarFlow;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

/** Stores the existing complete snapshot as JSON text through Spring Data JPA. */
@Repository
public class JpaSnapshotStorage implements SnapshotStorage {
    private static final long ROW_ID = 1L;

    private final SnapshotJpaRepository rows;
    private final JsonMapper mapper;
    private final Clock clock;
    private final SnapshotFile legacyFile;

    public JpaSnapshotStorage(SnapshotJpaRepository rows, Clock clock,
                              @Value("${car.data.file:./data/car-data.json}") String legacyPath,
                              @Value("${car.data.backup-count:10}") int backupCount) {
        this.rows = rows;
        this.mapper = JsonMappers.snapshotMapper();
        this.clock = clock;
        this.legacyFile = new SnapshotFile(java.nio.file.Path.of(legacyPath).toAbsolutePath(), backupCount,
                JsonMappers.snapshotMapper(), clock);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<SnapshotFile.Loaded> read() {
        Optional<SnapshotFile.Loaded> stored = rows.findById(ROW_ID).map(row -> new SnapshotFile.Loaded(
                mapper.readValue(row.getPayload().getBytes(java.nio.charset.StandardCharsets.UTF_8), Snapshot.class), false));
        if (stored.isPresent()) return stored;
        // Import a previous JSON snapshot once. The repository persists it to the configured database during startup.
        return legacyFile.read().map(loaded -> new SnapshotFile.Loaded(loaded.snapshot(), true));
    }

    @Override
    @Transactional
    public void write(Snapshot snapshot) {
        var existing = rows.findById(ROW_ID);
        // Keep the imported snapshot copy unchanged; relational tables are authoritative for CAR Flow writes.
        List<CarFlow> retainedFlows = existing
                .map(row -> mapper.readValue(row.getPayload().getBytes(java.nio.charset.StandardCharsets.UTF_8),
                        Snapshot.class).flows())
                .orElse(snapshot.flows());
        Snapshot stamped = new Snapshot(Snapshot.CURRENT_SCHEMA_VERSION, OffsetDateTime.now(clock), snapshot.settings(),
                snapshot.cars(), snapshot.auditLog(), retainedFlows, snapshot.problemRecords());
        String payload = mapper.writeValueAsString(stamped);
        rows.save(existing.map(row -> {
            row.setPayload(payload);
            return row;
        }).orElseGet(() -> new SnapshotRow(ROW_ID, payload)));
    }

    @Override
    public String backup(String reason) {
        return legacyFile.backup(reason);
    }
}
