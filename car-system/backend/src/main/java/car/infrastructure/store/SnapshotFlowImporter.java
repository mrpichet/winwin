package car.infrastructure.store;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

@Component
public class SnapshotFlowImporter implements ApplicationRunner {
    private final SnapshotJpaRepository snapshots;
    private final RelationalFlowRepository flows;

    public SnapshotFlowImporter(SnapshotJpaRepository snapshots, RelationalFlowRepository flows) {
        this.snapshots = snapshots;
        this.flows = flows;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        flows.migrateV2Content();
        snapshots.findById(1L).ifPresent(row -> {
            flows.importLegacyFlows(readSnapshot(row).flows());
        });
    }

    private Snapshot readSnapshot(SnapshotRow row) {
        return JsonMappers.snapshotMapper().readValue(row.getPayload().getBytes(StandardCharsets.UTF_8), Snapshot.class);
    }
}
