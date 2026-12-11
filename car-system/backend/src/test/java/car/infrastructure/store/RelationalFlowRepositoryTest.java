package car.infrastructure.store;

import car.domain.flow.CarFlow;
import car.domain.flow.ConfirmedCause;
import car.domain.flow.CauseKind;
import car.domain.flow.EffectivenessMeasure;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowFixtures;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowSelection;
import car.domain.flow.rootcause.FishboneAnalysis;
import car.domain.flow.rootcause.FishboneCategory;
import car.domain.flow.rootcause.FishboneItem;
import car.domain.flow.rootcause.ItemSource;
import car.domain.flow.rootcause.RootCauseState;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class RelationalFlowRepositoryTest {
    private EmbeddedDatabase database;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        database = new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2).build();
        jdbc = new JdbcTemplate(database);
        jdbc.execute("""
                CREATE TABLE car_flow (
                    id VARCHAR(100) PRIMARY KEY, code VARCHAR(50) UNIQUE, title VARCHAR(200),
                    level VARCHAR(30), scope_mode VARCHAR(30), scope_from DATE, scope_to DATE,
                    technique VARCHAR(30), actions_confirmed BOOLEAN, completed_step INT, version BIGINT,
                    created_by VARCHAR(100), created_at TIMESTAMP WITH TIME ZONE, updated_at TIMESTAMP WITH TIME ZONE
                )
                """);
        jdbc.execute("""
                CREATE TABLE car_flow_project (
                    flow_id VARCHAR(100), project_code VARCHAR(100), position INT,
                    PRIMARY KEY(flow_id, project_code),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE car_flow_content (
                    flow_id VARCHAR(100) PRIMARY KEY, content CLOB,
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_pareto_weight (
                    flow_id VARCHAR(100), group_id VARCHAR(100), weight DOUBLE,
                    PRIMARY KEY(flow_id, group_id),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_hypothesis_config (
                    flow_id VARCHAR(100) PRIMARY KEY, alpha DOUBLE,
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_problem (
                    flow_id VARCHAR(100), id VARCHAR(100), position INT, name VARCHAR(500), category VARCHAR(500),
                    project_code VARCHAR(100), project_id VARCHAR(100), description CLOB, frequency INT,
                    weight DECIMAL(38, 18),
                    PRIMARY KEY(flow_id, id), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id) ON DELETE CASCADE
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_problem_column (
                    flow_id VARCHAR(100), column_name VARCHAR(100), position INT,
                    PRIMARY KEY(flow_id, column_name), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id) ON DELETE CASCADE
                )
                """);
        jdbc.execute("""
                CREATE TABLE problem_group (
                    flow_id VARCHAR(100), id VARCHAR(100), position INT, name VARCHAR(500), origin VARCHAR(30),
                    PRIMARY KEY(flow_id, id), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id) ON DELETE CASCADE
                )
                """);
        jdbc.execute("""
                CREATE TABLE problem_group_problem (
                    flow_id VARCHAR(100), group_id VARCHAR(100), problem_id VARCHAR(100), position INT,
                    PRIMARY KEY(flow_id, group_id, problem_id), UNIQUE(flow_id, group_id, position),
                    FOREIGN KEY(flow_id, group_id) REFERENCES problem_group(flow_id, id),
                    FOREIGN KEY(flow_id, problem_id) REFERENCES flow_problem(flow_id, id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_selection (
                    flow_id VARCHAR(100) PRIMARY KEY, recommended_group_id VARCHAR(100),
                    follows_result BOOLEAN, reason CLOB,
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id),
                    FOREIGN KEY(flow_id, recommended_group_id) REFERENCES problem_group(flow_id, id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_selection_group (
                    flow_id VARCHAR(100), group_id VARCHAR(100), position INT,
                    PRIMARY KEY(flow_id, group_id), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id) REFERENCES flow_selection(flow_id),
                    FOREIGN KEY(flow_id, group_id) REFERENCES problem_group(flow_id, id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE root_cause_state (
                    flow_id VARCHAR(100) PRIMARY KEY, generator VARCHAR(30), note CLOB,
                    generated_at TIMESTAMP WITH TIME ZONE,
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE root_cause_analysis (
                    flow_id VARCHAR(100), analysis_role VARCHAR(20), method VARCHAR(30),
                    PRIMARY KEY(flow_id, analysis_role),
                    FOREIGN KEY(flow_id) REFERENCES root_cause_state(flow_id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE root_cause_item (
                    flow_id VARCHAR(100), analysis_role VARCHAR(20), id VARCHAR(100), position INT,
                    source VARCHAR(30), category VARCHAR(100), cause CLOB, level INT, question CLOB, answer CLOB,
                    failure_mode CLOB, effect CLOB, severity INT, occurrence INT, detection INT,
                    PRIMARY KEY(flow_id, analysis_role, id), UNIQUE(flow_id, analysis_role, position),
                    FOREIGN KEY(flow_id, analysis_role) REFERENCES root_cause_analysis(flow_id, analysis_role)
                )
                """);
        jdbc.execute("""
                CREATE TABLE confirmed_cause (
                    flow_id VARCHAR(100), id VARCHAR(100), position INT, text CLOB, kind VARCHAR(30),
                    root_cause_item_id VARCHAR(100), root_cause_analysis_role VARCHAR(20),
                    PRIMARY KEY(flow_id, id), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id, root_cause_analysis_role, root_cause_item_id)
                        REFERENCES root_cause_item(flow_id, analysis_role, id),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_action (
                    flow_id VARCHAR(100), id VARCHAR(100), position INT, title VARCHAR(500), details CLOB,
                    owner_id VARCHAR(100), due_date DATE, PRIMARY KEY(flow_id, id), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE flow_action_cause (
                    flow_id VARCHAR(100), action_id VARCHAR(100), cause_id VARCHAR(100), position INT,
                    PRIMARY KEY(flow_id, action_id, cause_id), UNIQUE(flow_id, action_id, position),
                    FOREIGN KEY(flow_id, action_id) REFERENCES flow_action(flow_id, id),
                    FOREIGN KEY(flow_id, cause_id) REFERENCES confirmed_cause(flow_id, id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE effectiveness_result (
                    flow_id VARCHAR(100) PRIMARY KEY, checked_on DATE, conclusion CLOB,
                    FOREIGN KEY(flow_id) REFERENCES car_flow(id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE effectiveness_measure (
                    flow_id VARCHAR(100), id VARCHAR(100), position INT, metric VARCHAR(500),
                    before_value DOUBLE, after_value DOUBLE, lower_is_better BOOLEAN,
                    PRIMARY KEY(flow_id, id), UNIQUE(flow_id, position),
                    FOREIGN KEY(flow_id) REFERENCES effectiveness_result(flow_id)
                )
                """);
        jdbc.execute("""
                CREATE TABLE car_flow_data_migration (
                    migration_key VARCHAR(100) PRIMARY KEY,
                    completed_at TIMESTAMP WITH TIME ZONE,
                    imported_flows INT
                )
                """);
        jdbc.execute("""
                CREATE TABLE car_flow_detail_migration (
                    migration_key VARCHAR(100) PRIMARY KEY,
                    completed_at TIMESTAMP WITH TIME ZONE,
                    migrated_flows INT
                )
                """);
        jdbc.execute("""
                CREATE TABLE car_flow_content_legacy (
                    flow_id VARCHAR(100) PRIMARY KEY,
                    content CLOB
                )
                """);
    }

    @AfterEach
    void tearDown() {
        database.shutdown();
    }

    @Test
    void legacyImportIsAtomicAndIdempotent() {
        RelationalFlowRepository repository = new RelationalFlowRepository(jdbc);
        TransactionTemplate tx = new TransactionTemplate(new DataSourceTransactionManager(database));
        CarFlow flow = FlowFixtures.flow(4);
        CarFlow duplicateCode = reidentified(flow, "flow-2", flow.code(), null);

        assertThrows(RuntimeException.class, () -> tx.execute(status ->
                repository.importLegacyFlows(java.util.List.of(flow, duplicateCode))));
        assertEquals(0, count("SELECT COUNT(*) FROM car_flow"));
        assertEquals(0, count("SELECT COUNT(*) FROM car_flow_data_migration"));
        assertEquals(1, tx.execute(status -> repository.importLegacyFlows(java.util.List.of(flow))).intValue());
        assertEquals(0, tx.execute(status -> repository.importLegacyFlows(java.util.List.of())).intValue());
        assertEquals(1, new RelationalFlowRepository(jdbc).findAllFlows().size());
        assertEquals(1, count("SELECT imported_flows FROM car_flow_data_migration"));
    }

    @Test
    void legacyFieldRepairRunsOnlyWhenImportingOldFlowData() {
        RelationalFlowRepository repository = new RelationalFlowRepository(jdbc);
        CarFlow source = FlowFixtures.flow(2);
        FlowProblem original = source.problems().getFirst();
        FlowProblem legacy = new FlowProblem(original.id(), "", original.category(), original.projectCode(),
                original.projectId(), original.description(), original.frequency(), original.weight());
        assertEquals("", legacy.name());

        CarFlow oldFlow = source.toBuilder().problems(source.problems().stream()
                .map(problem -> problem.id().equals(original.id()) ? legacy : problem).toList()).build();
        repository.importLegacyFlows(List.of(oldFlow));

        FlowProblem imported = repository.findFlow(source.id()).orElseThrow().problems().getFirst();
        assertEquals(original.category(), imported.name());
        assertEquals("", imported.category());
    }

    @Test
    void migratesV2JsonOnceAndClearsLegacyRows() {
        RelationalFlowRepository repository = new RelationalFlowRepository(jdbc);
        CarFlow flow = completeFlow();
        repository.importLegacyFlows(List.of(flow));
        PersistedContent content = new PersistedContent(flow.problems(), flow.columnOrder(), flow.groups(),
                flow.selection(), flow.rootCause(), flow.causes(), flow.actions(), flow.effectiveness());
        jdbc.update("INSERT INTO car_flow_content_legacy (flow_id, content) VALUES (?, ?)", flow.id(),
                JsonMappers.snapshotMapper().writeValueAsString(content));
        TransactionTemplate tx = new TransactionTemplate(new DataSourceTransactionManager(database));

        assertEquals(1, tx.execute(status -> repository.migrateV2Content()).intValue());
        assertEquals(0, count("SELECT COUNT(*) FROM car_flow_content_legacy"));
        assertEquals(0, tx.execute(status -> repository.migrateV2Content()).intValue());
        CarFlow reloaded = repository.findFlow(flow.id()).orElseThrow();
        assertEquals(flow.rootCause(), reloaded.rootCause());
        assertEquals(flow.actions(), reloaded.actions());
        assertEquals(flow.effectiveness(), reloaded.effectiveness());
    }

    static CarFlow completeFlow() {
        CarFlow base = FlowFixtures.flow(8);
        FishboneItem item = new FishboneItem("rc-1", FishboneCategory.METHOD, "Missing review", ItemSource.SYSTEM_RULE);
        RootCauseState root = new RootCauseState(new FishboneAnalysis(java.util.List.of(item)),
                new FishboneAnalysis(java.util.List.of(item)), ItemSource.SYSTEM_RULE, "generated",
                java.time.OffsetDateTime.parse("2026-12-03T10:00:00+07:00"));
        return base.toBuilder()
                .selection(new FlowSelection(java.util.List.of("g1", "g2"), "g1", true, null))
                .rootCause(root)
                .causes(java.util.List.of(new ConfirmedCause("cause-1", "Missing review", CauseKind.OCCURRENCE, "rc-1")))
                .actions(java.util.List.of(new FlowAction("action-1", "Add review", "Details", "u-owner",
                        java.time.LocalDate.of(2026, 12, 31), java.util.List.of("cause-1"))))
                .effectiveness(new EffectivenessResult(java.util.List.of(
                        new EffectivenessMeasure("measure-1", "Defects", 10, 4, true)),
                        java.time.LocalDate.of(2026, 12, 1), "Improved"))
                .build();
    }

    private static CarFlow reidentified(CarFlow flow, String id, String code, RootCauseState rootCause) {
        return new CarFlow(id, code, flow.title(), flow.scope(), flow.technique(), flow.alpha(), flow.problems(),
                flow.columnOrder(), flow.groups(), flow.weights(), flow.selection(), rootCause, flow.causes(),
                flow.actions(), flow.actionsConfirmed(), flow.effectiveness(), flow.completedStep(), flow.version(),
                flow.createdBy(), flow.createdAt(), flow.updatedAt());
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args).intValue();
    }

    private record PersistedContent(java.util.List<car.domain.flow.FlowProblem> problems,
                                   java.util.List<String> columnOrder,
                                   java.util.List<car.domain.flow.ProblemGroup> groups,
                                   FlowSelection selection, RootCauseState rootCause,
                                   java.util.List<ConfirmedCause> causes, java.util.List<FlowAction> actions,
                                   EffectivenessResult effectiveness) { }
}
