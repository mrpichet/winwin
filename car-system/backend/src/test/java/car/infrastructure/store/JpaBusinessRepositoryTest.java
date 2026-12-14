package car.infrastructure.store;

import car.application.port.DataAdminPort;
import car.domain.error.VersionConflictException;
import car.domain.model.AuditEntry;
import car.domain.model.Car;
import car.domain.model.Channel;
import car.domain.model.Settings;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.OffsetDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
class JpaBusinessRepositoryTest {
    @Autowired private JpaBusinessRepository repository;
    @Autowired private DataAdminPort dataAdmin;
    @Autowired private JpaSnapshotMigrationService migration;
    @Autowired private JpaFlowRepository flows;
    @Autowired private JpaMigrationDataRepository migrations;

    @BeforeEach
    void reset() {
        dataAdmin.resetToSeed();
    }

    @Test
    void carCrudAndOptimisticVersionArePersisted() {
        Car car = repository.findAll().getFirst();
        long version = car.getVersion();
        String oldCode = car.getCarCode();
        car.setCarCode(oldCode + "-JPA");

        Car updated = repository.update(car, version);

        assertEquals(version + 1, updated.getVersion());
        assertEquals(updated.getCarCode(), repository.findById(updated.getId()).orElseThrow().getCarCode());
        assertTrue(repository.existsByCode(updated.getCarCode(), null));
        assertFalse(repository.existsByCode(oldCode, null));
        assertFalse(repository.existsByCode(updated.getCarCode(), updated.getId()));
        assertThrows(VersionConflictException.class, () -> repository.update(car, version));
    }

    @Test
    void insertedCarAppearsAfterExistingCars() {
        Car car = new Car();
        car.setId("jpa-order-" + UUID.randomUUID());
        car.setCarCode("JPA-ORDER-" + UUID.randomUUID());

        repository.insert(car);

        assertEquals(car.getId(), repository.findAll().getLast().getId());
    }

    @Test
    void settingsAuditAndProblemRecordsRoundTrip() {
        Settings settings = repository.load();
        long version = settings.getVersion();
        settings.setLongHoldDays(settings.getLongHoldDays() + 1);
        assertEquals(version + 1, repository.save(settings, version).getVersion());

        String carId = repository.findAll().getFirst().getId();
        AuditEntry entry = new AuditEntry("jpa-test-" + UUID.randomUUID(), OffsetDateTime.now(),
                "jpa-test", "JPA Test", Channel.SYSTEM, null, carId, null, "TEST", "persisted by JPA");
        repository.append(entry);
        assertTrue(repository.findByCar(carId).stream().anyMatch(existing -> existing.id().equals(entry.id())));
        assertTrue(repository.recent(0).isEmpty());

        assertFalse(repository.findAllProblemRecords().isEmpty());
    }

    @Test
    void completedSnapshotMigrationIsIdempotent() {
        int carCount = repository.findAll().size();
        int problemCount = repository.findAllProblemRecords().size();

        migration.migrateIfNeeded();

        assertEquals(carCount, repository.findAll().size());
        assertEquals(problemCount, repository.findAllProblemRecords().size());
    }

    @Test
    void migratesBusinessSnapshotWithoutReplacingExistingFlows() {
        var existingFlows = flows.findAllFlows();
        repository.clearBusinessData();
        migrations.deleteById("business-persistence-jpa-v1");

        migration.migrateIfNeeded();

        assertTrue(migrations.existsById("business-persistence-jpa-v1"));
        assertFalse(repository.isEmpty());
        assertEquals(existingFlows, flows.findAllFlows());
    }

    @Test
    void refusesMigrationWhenBusinessTablesAlreadyContainData() {
        int carCount = repository.findAll().size();
        migrations.deleteById("business-persistence-jpa-v1");

        assertThrows(IllegalStateException.class, migration::migrateIfNeeded);

        assertFalse(migrations.existsById("business-persistence-jpa-v1"));
        assertEquals(carCount, repository.findAll().size());
    }
}
