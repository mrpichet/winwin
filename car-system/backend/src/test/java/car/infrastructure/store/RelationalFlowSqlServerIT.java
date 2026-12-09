package car.infrastructure.store;

import car.domain.flow.CarFlow;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowFixtures;
import car.domain.flow.Technique;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIfEnvironmentVariable(named = "RUN_CAR_SQLSERVER_IT", matches = "true")
class RelationalFlowSqlServerIT {
    @Autowired private RelationalFlowRepository flows;
    @Autowired private SnapshotJpaRepository snapshots;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void flywaySnapshotImportAndCrudPreserveSnapshot() {
        String initialSnapshotHash = System.getenv("CAR_SNAPSHOT_SHA256_BEFORE");
        assertTrue(initialSnapshotHash != null && !initialSnapshotHash.isBlank(),
                "Set CAR_SNAPSHOT_SHA256_BEFORE from a read-only pre-migration snapshot hash");

        Snapshot snapshot = JsonMappers.snapshotMapper().readValue(snapshots.findById(1L).orElseThrow()
                .getPayload().getBytes(java.nio.charset.StandardCharsets.UTF_8), Snapshot.class);
        assertEquals(snapshot.flows().size(), flows.findAllFlows().size());
        assertEquals(0, jdbc.queryForObject(
                "SELECT COUNT(*) FROM dbo.car_flow_content_legacy", Integer.class));

        String suffix = UUID.randomUUID().toString().replace("-", "");
        CarFlow source = RelationalFlowRepositoryTest.completeFlow();
        CarFlow unique = copy(source, "sql-it-" + suffix, "FLOW-IT-" + suffix.substring(0, 12));
        CarFlow inserted = flows.insertFlow(unique);
        assertEquals(1, inserted.version());

        CarFlow hypothesis = inserted.toBuilder().technique(Technique.HYPOTHESIS).alpha(0.1).build();
        CarFlow updated = flows.updateFlow(hypothesis, inserted.version());
        assertEquals(2, updated.version());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM flow_pareto_weight WHERE flow_id = ?",
                Integer.class, updated.id()));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM flow_hypothesis_config WHERE flow_id = ?",
                Integer.class, updated.id()));
        CarFlow reloaded = new RelationalFlowRepository(jdbc).findFlow(updated.id()).orElseThrow();
        assertEquals(updated.rootCause(), reloaded.rootCause());
        assertEquals(updated.actions(), reloaded.actions());
        assertEquals(updated.effectiveness(), reloaded.effectiveness());

        CarFlow invalid = updated.toBuilder().actions(List.of(new FlowAction("sql-it-bad", "Bad link", null,
                "u", java.time.LocalDate.now(), List.of("missing-cause")))).build();
        assertThrows(RuntimeException.class, () -> flows.updateFlow(invalid, updated.version()));
        assertEquals(updated.version(), flows.findFlow(updated.id()).orElseThrow().version());
        flows.deleteFlow(updated.id(), updated.version());
        assertTrue(flows.findFlow(updated.id()).isEmpty());

        String finalSnapshotHash = jdbc.queryForObject("""
                SELECT CONVERT(varchar(64), HASHBYTES('SHA2_256', CONVERT(varbinary(max), payload)), 2)
                FROM dbo.car_snapshot WHERE id = 1
                """, String.class);
        assertEquals(initialSnapshotHash, finalSnapshotHash);
    }

    private static CarFlow copy(CarFlow flow, String id, String code) {
        return new CarFlow(id, code, flow.title(), flow.scope(), flow.technique(), flow.alpha(), flow.problems(),
                flow.columnOrder(), flow.groups(), flow.weights(), flow.selection(), flow.rootCause(), flow.causes(),
                flow.actions(), flow.actionsConfirmed(), flow.effectiveness(), flow.completedStep(), 0,
                flow.createdBy(), flow.createdAt(), flow.updatedAt());
    }
}
