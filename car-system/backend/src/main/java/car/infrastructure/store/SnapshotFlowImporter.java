package car.infrastructure.store;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Order(1)
@ConditionalOnProperty(name = "car.persistence.legacy-flow-import.enabled", havingValue = "true", matchIfMissing = true)
public class SnapshotFlowImporter implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final RelationalFlowRepository flows;

    public SnapshotFlowImporter(JdbcTemplate jdbc, RelationalFlowRepository flows) {
        this.jdbc = jdbc;
        this.flows = flows;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        flows.migrateV2Content();
        jdbc.query("SELECT payload FROM car_snapshot WHERE id = ?",
                        (rs, rowNum) -> rs.getString(1), 1L)
                .stream()
                .findFirst()
                .map(payload -> JsonMappers.snapshotMapper().readValue(payload, Snapshot.class))
                .ifPresent(snapshot -> flows.importLegacyFlows(snapshot.flows()));
    }
}
