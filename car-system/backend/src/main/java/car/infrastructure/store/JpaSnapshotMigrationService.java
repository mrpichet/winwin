package car.infrastructure.store;

import car.domain.flow.CarFlow;
import car.infrastructure.seed.SeedData;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Qualifier;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class JpaSnapshotMigrationService {
    private static final String MIGRATION_KEY = "business-persistence-jpa-v1";

    private final JpaMigrationDataRepository migrations;
    private final JpaBusinessRepository business;
    private final JpaFlowRepository flows;
    private final RelationalFlowRepository legacyFlows;
    private final SnapshotStorage snapshots;
    private final Clock clock;

    public JpaSnapshotMigrationService(JpaMigrationDataRepository migrations, JpaBusinessRepository business,
                                       JpaFlowRepository flows, RelationalFlowRepository legacyFlows,
                                       @Qualifier("jdbcSnapshotStorage") SnapshotStorage snapshots, Clock clock) {
        this.migrations = migrations;
        this.business = business;
        this.flows = flows;
        this.legacyFlows = legacyFlows;
        this.snapshots = snapshots;
        this.clock = clock;
    }

    @Transactional
    public void migrateIfNeeded() {
        if (migrations.existsById(MIGRATION_KEY)) return;
        if (!business.isEmpty()) {
            throw new IllegalStateException(
                    "JPA business tables contain data but the business persistence migration marker is missing");
        }

        Snapshot legacySnapshot = snapshots.read()
                .map(SnapshotFile.Loaded::snapshot)
                .orElseGet(() -> new SeedData(clock).get());
        Snapshot seed = new SeedData(clock).get();
        Snapshot source = withRequiredSettings(legacySnapshot, seed);
        business.importSnapshotData(source);

        int importedFlows = 0;
        if (flows.isEmpty()) {
            List<CarFlow> persistedFlows = legacyFlows.findAllFlows();
            List<CarFlow> sourceFlows = persistedFlows.isEmpty() ? source.flows() : persistedFlows;
            importedFlows = flows.importLegacyFlows(sourceFlows);
        }
        int importedRecords = source.cars().size() + source.auditLog().size()
                + source.problemRecords().size() + importedFlows;
        migrations.saveAndFlush(new JpaMigrationEntity(MIGRATION_KEY, OffsetDateTime.now(clock), importedRecords));
    }

    private static Snapshot withRequiredSettings(Snapshot source, Snapshot seed) {
        if (source.settings() != null) return source;
        return new Snapshot(source.schemaVersion(), source.savedAt(), seed.settings(), source.cars(),
                source.auditLog(), source.flows(), source.problemRecords());
    }
}
