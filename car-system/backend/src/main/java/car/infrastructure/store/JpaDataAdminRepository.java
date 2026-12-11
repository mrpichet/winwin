package car.infrastructure.store;

import car.application.port.DataAdminPort;
import car.infrastructure.seed.SeedData;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;

@Repository
public class JpaDataAdminRepository implements DataAdminPort {
    private final JpaBusinessRepository business;
    private final JpaFlowRepository flows;
    private final SnapshotFile snapshotFile;
    private final Clock clock;

    public JpaDataAdminRepository(JpaBusinessRepository business, JpaFlowRepository flows,
                                  SnapshotFile snapshotFile, Clock clock) {
        this.business = business;
        this.flows = flows;
        this.snapshotFile = snapshotFile;
        this.clock = clock;
    }

    @Override
    @Transactional
    public String resetToSeed() {
        snapshotFile.write(business.snapshot(flows.findAllFlows()));
        String backup = snapshotFile.backup("before-reset");
        var seed = new SeedData(clock).get();
        business.clearBusinessData();
        flows.replaceAllFlows(seed.flows());
        business.importSnapshotData(seed);
        return backup;
    }
}
