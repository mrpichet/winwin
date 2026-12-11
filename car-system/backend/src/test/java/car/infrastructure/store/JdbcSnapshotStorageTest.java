package car.infrastructure.store;

import car.infrastructure.seed.SeedData;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class JdbcSnapshotStorageTest {
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-01T03:00:00Z"),
            ZoneId.of("Asia/Bangkok"));

    private EmbeddedDatabase database;
    private JdbcSnapshotStorage storage;

    @BeforeEach
    void setUp(@TempDir Path dir) {
        database = new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2).build();
        JdbcTemplate jdbc = new JdbcTemplate(database);
        jdbc.execute("CREATE TABLE car_snapshot (id BIGINT PRIMARY KEY, payload CLOB NOT NULL)");
        storage = new JdbcSnapshotStorage(jdbc, CLOCK, dir.resolve("legacy.json").toString(), 3);
    }

    @AfterEach
    void tearDown() {
        database.shutdown();
    }

    @Test
    void insertsThenUpdatesSnapshotAndKeepsRelationalFlows() {
        Snapshot initial = new SeedData(CLOCK).get();
        storage.write(initial);

        Snapshot update = new Snapshot(Snapshot.CURRENT_SCHEMA_VERSION, initial.savedAt(), initial.settings(),
                initial.cars(), initial.auditLog(), List.of(), initial.problemRecords());
        storage.write(update);

        SnapshotFile.Loaded loaded = storage.read().orElseThrow();
        assertFalse(loaded.migrated());
        assertEquals(initial.flows(), loaded.snapshot().flows());
        assertEquals(update.cars().stream().map(car -> car.getId()).toList(),
                loaded.snapshot().cars().stream().map(car -> car.getId()).toList());
    }
}
