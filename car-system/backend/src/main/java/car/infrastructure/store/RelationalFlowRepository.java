package car.infrastructure.store;

import car.application.port.FlowRepository;
import car.domain.error.NotFoundException;
import car.domain.error.VersionConflictException;
import car.domain.flow.CauseKind;
import car.domain.flow.CarFlow;
import car.domain.flow.ChiSquareTest;
import car.domain.flow.ConfirmedCause;
import car.domain.flow.EffectivenessMeasure;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.FlowAction;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowScope;
import car.domain.flow.FlowSelection;
import car.domain.flow.GroupOrigin;
import car.domain.flow.ProblemGroup;
import car.domain.flow.ScopeMode;
import car.domain.flow.Technique;
import car.domain.flow.rootcause.FishboneCategory;
import car.domain.flow.rootcause.FishboneItem;
import car.domain.flow.rootcause.FmeaItem;
import car.domain.flow.rootcause.ItemSource;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseMethodType;
import car.domain.flow.rootcause.RootCauseState;
import car.domain.flow.rootcause.WhyItem;
import car.domain.model.CarLevel;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class RelationalFlowRepository implements FlowRepository {
    private static final String SNAPSHOT_IMPORT_KEY = "snapshot-v4";
    private static final String CONTENT_IMPORT_KEY = "v2-content-to-relational";

    private final JdbcTemplate jdbc;
    private final JsonMapper mapper = JsonMappers.snapshotMapper();

    public RelationalFlowRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CarFlow> findFlow(String id) {
        List<FlowHead> heads = jdbc.query("SELECT * FROM car_flow WHERE id = ?", (rs, row) -> new FlowHead(
                rs.getString("id"), rs.getString("code"), rs.getString("title"),
                CarLevel.valueOf(rs.getString("level")), ScopeMode.valueOf(rs.getString("scope_mode")),
                date(rs, "scope_from"), date(rs, "scope_to"), Technique.valueOf(rs.getString("technique")),
                rs.getBoolean("actions_confirmed"), rs.getInt("completed_step"), rs.getLong("version"),
                rs.getString("created_by"), rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("updated_at", OffsetDateTime.class)), id);
        if (heads.isEmpty()) return Optional.empty();

        FlowHead h = heads.getFirst();
        List<String> projects = jdbc.query(
                "SELECT project_code FROM car_flow_project WHERE flow_id = ? ORDER BY position",
                (rs, row) -> rs.getString(1), id);
        List<FlowProblem> problems = jdbc.query("""
                SELECT id, name, category, project_code, project_id, description, frequency, weight
                FROM flow_problem WHERE flow_id = ? ORDER BY position
                """, (rs, row) -> new FlowProblem(rs.getString("id"), rs.getString("name"),
                rs.getString("category"), rs.getString("project_code"), rs.getString("project_id"),
                rs.getString("description"), rs.getInt("frequency"), rs.getDouble("weight")), id);
        List<String> columns = jdbc.query(
                "SELECT column_name FROM flow_problem_column WHERE flow_id = ? ORDER BY position",
                (rs, row) -> rs.getString(1), id);
        List<ProblemGroup> groups = loadGroups(id);
        FlowSelection selection = loadSelection(id);
        RootCauseState rootCause = loadRootCause(id);
        List<ConfirmedCause> causes = jdbc.query("""
                SELECT id, text, kind, root_cause_item_id FROM confirmed_cause
                WHERE flow_id = ? ORDER BY position
                """, (rs, row) -> new ConfirmedCause(rs.getString("id"), rs.getString("text"),
                CauseKind.valueOf(rs.getString("kind")), rs.getString("root_cause_item_id")), id);
        List<FlowAction> actions = loadActions(id);
        EffectivenessResult effectiveness = loadEffectiveness(id);

        double alpha = h.technique() == Technique.HYPOTHESIS
                ? jdbc.queryForObject("SELECT alpha FROM flow_hypothesis_config WHERE flow_id = ?", Double.class, id)
                : ChiSquareTest.DEFAULT_ALPHA;
        Map<String, Double> weights = h.technique() == Technique.PARETO
                ? jdbc.query("SELECT group_id, weight FROM flow_pareto_weight WHERE flow_id = ?",
                        (rs, row) -> Map.entry(rs.getString(1), rs.getDouble(2)), id)
                        .stream().collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue))
                : Map.of();
        FlowScope scope = new FlowScope(h.level(), h.scopeMode(), projects, h.scopeFrom(), h.scopeTo());
        return Optional.of(new CarFlow(h.id(), h.code(), h.title(), scope, h.technique(), alpha, problems, columns,
                groups, weights, selection, rootCause, causes, actions, h.actionsConfirmed(), effectiveness,
                h.completedStep(), h.version(), h.createdBy(), h.createdAt(), h.updatedAt()));
    }

    @Override
    @Transactional(readOnly = true)
    public List<CarFlow> findAllFlows() {
        List<String> ids = jdbc.query("SELECT id FROM car_flow ORDER BY created_at, id",
                (rs, row) -> rs.getString(1));
        return ids.stream().map(id -> findFlow(id).orElseThrow()).toList();
    }

    @Transactional
    public void replaceAllFlows(List<CarFlow> replacement) {
        List<String> ids = jdbc.query("SELECT id FROM car_flow", (rs, row) -> rs.getString(1));
        for (String id : ids) {
            deleteDetails(id);
            jdbc.update("DELETE FROM car_flow_project WHERE flow_id = ?", id);
            jdbc.update("DELETE FROM car_flow WHERE id = ?", id);
        }
        replacement.forEach(flow -> {
            insertHead(flow);
            insertDetails(flow);
        });
    }

    @Override
    @Transactional
    public CarFlow insertFlow(CarFlow flow) {
        CarFlow stored = flow.toBuilder().version(1).build();
        insertHead(stored);
        insertDetails(stored);
        return findFlow(stored.id()).orElseThrow();
    }

    @Override
    @Transactional
    public CarFlow updateFlow(CarFlow flow, long expectedVersion) {
        int reserved = jdbc.update("UPDATE car_flow SET version = ? WHERE id = ? AND version = ?",
                expectedVersion + 1, flow.id(), expectedVersion);
        if (reserved == 0) {
            Long current = jdbc.query("SELECT version FROM car_flow WHERE id = ?",
                    rs -> rs.next() ? rs.getLong(1) : null, flow.id());
            if (current == null) throw new NotFoundException("ไม่พบ CAR Flow รหัส " + flow.id());
            throw new VersionConflictException(expectedVersion, current);
        }
        deleteDetails(flow.id());
        jdbc.update("DELETE FROM car_flow_project WHERE flow_id = ?", flow.id());
        jdbc.update("DELETE FROM car_flow WHERE id = ?", flow.id());
        CarFlow stored = flow.toBuilder().version(expectedVersion + 1).build();
        insertHead(stored);
        insertDetails(stored);
        return findFlow(stored.id()).orElseThrow();
    }

    @Override
    @Transactional
    public void deleteFlow(String id, long expectedVersion) {
        int reserved = jdbc.update("UPDATE car_flow SET version = ? WHERE id = ? AND version = ?",
                expectedVersion + 1, id, expectedVersion);
        if (reserved == 0) {
            Long current = jdbc.query("SELECT version FROM car_flow WHERE id = ?",
                    rs -> rs.next() ? rs.getLong(1) : null, id);
            if (current == null) throw new NotFoundException("ไม่พบ CAR Flow รหัส " + id);
            throw new VersionConflictException(expectedVersion, current);
        }
        deleteDetails(id);
        jdbc.update("DELETE FROM car_flow_project WHERE flow_id = ?", id);
        jdbc.update("DELETE FROM car_flow WHERE id = ?", id);
    }

    @Transactional
    public int importLegacyFlows(List<CarFlow> flows) {
        if (jdbc.queryForObject("""
                SELECT COUNT(*) FROM car_flow_data_migration WHERE migration_key = ?
                """, Integer.class, SNAPSHOT_IMPORT_KEY) > 0) return 0;
        int imported = 0;
        for (CarFlow flow : flows) {
            if (findFlow(flow.id()).isEmpty()) {
                insertHead(flow);
                insertDetails(flow);
                imported++;
            }
        }
        jdbc.update("""
                INSERT INTO car_flow_data_migration (migration_key, completed_at, imported_flows)
                VALUES (?, ?, ?)
                """, SNAPSHOT_IMPORT_KEY, OffsetDateTime.now(), imported);
        return imported;
    }

    @Transactional
    public int migrateV2Content() {
        if (migrationDone(CONTENT_IMPORT_KEY)) return 0;
        Integer legacyTables = jdbc.queryForObject("""
                SELECT CASE WHEN COUNT(*) > 0 THEN 1 ELSE 0 END
                FROM INFORMATION_SCHEMA.TABLES WHERE UPPER(TABLE_NAME) = 'CAR_FLOW_CONTENT_LEGACY'
                """, Integer.class);
        boolean legacyExists = legacyTables != null && legacyTables > 0;
        int migrated = 0;
        if (legacyExists) {
            List<LegacyFlowContent> rows = jdbc.query(
                    "SELECT flow_id, content FROM car_flow_content_legacy ORDER BY flow_id",
                    (rs, row) -> new LegacyFlowContent(rs.getString(1),
                            mapper.readValue(rs.getString(2), FlowContent.class)));
            for (LegacyFlowContent row : rows) {
                Optional<CarFlow> flow = findFlow(row.flowId());
                if (flow.isEmpty()) throw new IllegalStateException(
                        "Legacy CAR Flow content has no parent row: " + row.flowId());
                deleteDetails(row.flowId());
                insertDetails(flow.get(), row.content());
                migrated++;
            }
            jdbc.update("DELETE FROM car_flow_content_legacy");
        }
        markMigration(CONTENT_IMPORT_KEY, migrated);
        return migrated;
    }

    private boolean migrationDone(String key) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM car_flow_detail_migration WHERE migration_key = ?",
                Integer.class, key) > 0;
    }

    private void markMigration(String key, int count) {
        jdbc.update("""
                INSERT INTO car_flow_detail_migration (migration_key, completed_at, migrated_flows)
                VALUES (?, ?, ?)
                """, key, OffsetDateTime.now(), count);
    }

    private void insertHead(CarFlow flow) {
        jdbc.update("""
                INSERT INTO car_flow
                (id, code, title, level, scope_mode, scope_from, scope_to, technique, actions_confirmed,
                 completed_step, version, created_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, flow.id(), flow.code(), flow.title(), flow.scope().level().name(), flow.scope().mode().name(),
                sqlDate(flow.scope().from()), sqlDate(flow.scope().to()), flow.technique().name(),
                flow.actionsConfirmed(), flow.completedStep(), flow.version(), flow.createdBy(),
                flow.createdAt(), flow.updatedAt());
        for (int i = 0; i < flow.scope().projectCodes().size(); i++) {
            jdbc.update("INSERT INTO car_flow_project (flow_id, project_code, position) VALUES (?, ?, ?)",
                    flow.id(), flow.scope().projectCodes().get(i), i);
        }
    }

    private void insertDetails(CarFlow flow) {
        insertDetails(flow, FlowContent.from(flow));
    }

    private void insertDetails(CarFlow flow, FlowContent content) {
        String id = flow.id();
        for (int i = 0; i < content.problems().size(); i++) {
            FlowProblem p = content.problems().get(i);
            jdbc.update("""
                    INSERT INTO flow_problem
                    (flow_id, id, position, name, category, project_code, project_id, description, frequency, weight)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, id, p.id(), i, p.name(), p.category(), p.projectCode(), p.projectId(),
                    p.description(), p.frequency(), p.weight());
        }
        for (int i = 0; i < content.columnOrder().size(); i++) {
            jdbc.update("INSERT INTO flow_problem_column (flow_id, column_name, position) VALUES (?, ?, ?)",
                    id, content.columnOrder().get(i), i);
        }
        for (int i = 0; i < content.groups().size(); i++) {
            ProblemGroup group = content.groups().get(i);
            jdbc.update("INSERT INTO problem_group (flow_id, id, position, name, origin) VALUES (?, ?, ?, ?, ?)",
                    id, group.id(), i, group.name(), group.origin().name());
            for (int member = 0; member < group.problemIds().size(); member++) {
                jdbc.update("""
                        INSERT INTO problem_group_problem (flow_id, group_id, problem_id, position)
                        VALUES (?, ?, ?, ?)
                        """, id, group.id(), group.problemIds().get(member), member);
            }
        }
        if (content.selection() != null) {
            FlowSelection s = content.selection();
            jdbc.update("""
                    INSERT INTO flow_selection (flow_id, recommended_group_id, follows_result, reason)
                    VALUES (?, ?, ?, ?)
                    """, id, s.recommendedGroupId(), s.followsResult(), s.reason());
            for (int i = 0; i < s.groupIds().size(); i++) {
                jdbc.update("INSERT INTO flow_selection_group (flow_id, group_id, position) VALUES (?, ?, ?)",
                        id, s.groupIds().get(i), i);
            }
        }
        if (content.rootCause() != null) insertRootCause(id, content.rootCause());
        for (int i = 0; i < content.causes().size(); i++) {
            ConfirmedCause c = content.causes().get(i);
            jdbc.update("""
                    INSERT INTO confirmed_cause
                    (flow_id, id, position, text, kind, root_cause_item_id, root_cause_analysis_role)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """, id, c.id(), i, c.text(), c.kind().name(), c.rootCauseItemId(),
                    rootCauseRole(flow, c.rootCauseItemId()));
        }
        for (int i = 0; i < content.actions().size(); i++) {
            FlowAction a = content.actions().get(i);
            jdbc.update("""
                    INSERT INTO flow_action (flow_id, id, position, title, details, owner_id, due_date)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """, id, a.id(), i, a.title(), a.details(), a.ownerId(), sqlDate(a.dueDate()));
            for (int cause = 0; cause < a.causeIds().size(); cause++) {
                jdbc.update("""
                        INSERT INTO flow_action_cause (flow_id, action_id, cause_id, position)
                        VALUES (?, ?, ?, ?)
                        """, id, a.id(), a.causeIds().get(cause), cause);
            }
        }
        if (content.effectiveness() != null) {
            EffectivenessResult result = content.effectiveness();
            jdbc.update("INSERT INTO effectiveness_result (flow_id, checked_on, conclusion) VALUES (?, ?, ?)",
                    id, sqlDate(result.checkedOn()), result.conclusion());
            for (int i = 0; i < result.measures().size(); i++) {
                EffectivenessMeasure m = result.measures().get(i);
                jdbc.update("""
                        INSERT INTO effectiveness_measure
                        (flow_id, id, position, metric, before_value, after_value, lower_is_better)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """, id, m.id(), i, m.metric(), m.before(), m.after(), m.lowerIsBetter());
            }
        }
        if (flow.technique() == Technique.HYPOTHESIS) {
            jdbc.update("INSERT INTO flow_hypothesis_config (flow_id, alpha) VALUES (?, ?)", id, flow.alpha());
        } else if (flow.technique() == Technique.PARETO) {
            flow.weights().forEach((groupId, weight) -> jdbc.update(
                    "INSERT INTO flow_pareto_weight (flow_id, group_id, weight) VALUES (?, ?, ?)",
                    id, groupId, weight));
        }
    }

    private void insertRootCause(String flowId, RootCauseState state) {
        jdbc.update("INSERT INTO root_cause_state (flow_id, generator, note, generated_at) VALUES (?, ?, ?, ?)",
                flowId, enumName(state.generator()), state.note(), state.generatedAt());
        insertAnalysis(flowId, "SYSTEM", state.system());
        insertAnalysis(flowId, "CURRENT", state.current());
    }

    private void insertAnalysis(String flowId, String role, RootCauseAnalysis analysis) {
        if (analysis == null) return;
        jdbc.update("INSERT INTO root_cause_analysis (flow_id, analysis_role, method) VALUES (?, ?, ?)",
                flowId, role, analysis.method().name());
        for (int i = 0; i < analysis.items().size(); i++) {
            var item = analysis.items().get(i);
            String category = item instanceof FishboneItem f && f.category() != null ? f.category().name() : null;
            String cause = item instanceof FishboneItem f ? f.cause()
                    : item instanceof FmeaItem f ? f.cause() : null;
            Integer level = item instanceof WhyItem w ? w.level() : null;
            String question = item instanceof WhyItem w ? w.question() : null;
            String answer = item instanceof WhyItem w ? w.answer() : null;
            String failureMode = item instanceof FmeaItem f ? f.failureMode() : null;
            String effect = item instanceof FmeaItem f ? f.effect() : null;
            Integer severity = item instanceof FmeaItem f ? f.severity() : null;
            Integer occurrence = item instanceof FmeaItem f ? f.occurrence() : null;
            Integer detection = item instanceof FmeaItem f ? f.detection() : null;
            jdbc.update("""
                    INSERT INTO root_cause_item
                    (flow_id, analysis_role, id, position, source, category, cause, level, question, answer,
                     failure_mode, effect, severity, occurrence, detection)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, flowId, role, item.id(), i, item.source().name(), category, cause, level, question, answer,
                    failureMode, effect, severity, occurrence, detection);
        }
    }

    private List<ProblemGroup> loadGroups(String flowId) {
        List<GroupHead> groups = jdbc.query("""
                SELECT id, name, origin FROM problem_group WHERE flow_id = ? ORDER BY position
                """, (rs, row) -> new GroupHead(rs.getString(1), rs.getString(2),
                GroupOrigin.valueOf(rs.getString(3))), flowId);
        return groups.stream().map(g -> new ProblemGroup(g.id(), g.name(),
                jdbc.query("""
                        SELECT problem_id FROM problem_group_problem
                        WHERE flow_id = ? AND group_id = ? ORDER BY position
                        """, (rs, row) -> rs.getString(1), flowId, g.id()), g.origin())).toList();
    }

    private FlowSelection loadSelection(String flowId) {
        List<FlowSelection> result = jdbc.query("""
                SELECT recommended_group_id, follows_result, reason FROM flow_selection WHERE flow_id = ?
                """, (rs, row) -> new FlowSelection(
                jdbc.query("SELECT group_id FROM flow_selection_group WHERE flow_id = ? ORDER BY position",
                        (groupRs, groupRow) -> groupRs.getString(1), flowId),
                rs.getString("recommended_group_id"), rs.getBoolean("follows_result"), rs.getString("reason")), flowId);
        return result.stream().findFirst().orElse(null);
    }

    private RootCauseState loadRootCause(String flowId) {
        List<RootCauseStateHead> rows = jdbc.query("""
                SELECT generator, note, generated_at FROM root_cause_state WHERE flow_id = ?
                """, (rs, row) -> new RootCauseStateHead(rs.getString(1), rs.getString(2),
                rs.getObject(3, OffsetDateTime.class)), flowId);
        if (rows.isEmpty()) return null;
        RootCauseStateHead head = rows.getFirst();
        Map<String, RootCauseAnalysis> analyses = new LinkedHashMap<>();
        jdbc.query("SELECT analysis_role, method FROM root_cause_analysis WHERE flow_id = ?",
                (rs, row) -> Map.entry(rs.getString(1), RootCauseMethodType.valueOf(rs.getString(2))), flowId)
                .forEach(entry -> analyses.put(entry.getKey(), loadAnalysis(flowId, entry.getKey(), entry.getValue())));
        return new RootCauseState(analyses.get("SYSTEM"), analyses.get("CURRENT"),
                head.generator() == null ? null : ItemSource.valueOf(head.generator()), head.note(), head.generatedAt());
    }

    private RootCauseAnalysis loadAnalysis(String flowId, String role, RootCauseMethodType method) {
        List<RootItemRow> rows = jdbc.query("""
                SELECT id, source, category, cause, level, question, answer, failure_mode, effect,
                       severity, occurrence, detection
                FROM root_cause_item WHERE flow_id = ? AND analysis_role = ? ORDER BY position
                """, (rs, row) -> new RootItemRow(rs.getString("id"), ItemSource.valueOf(rs.getString("source")),
                rs.getString("category"), rs.getString("cause"), (Integer) rs.getObject("level"),
                rs.getString("question"), rs.getString("answer"), rs.getString("failure_mode"),
                rs.getString("effect"), (Integer) rs.getObject("severity"), (Integer) rs.getObject("occurrence"),
                (Integer) rs.getObject("detection")), flowId, role);
        List<? extends car.domain.flow.rootcause.RootCauseItem> items = rows.stream().map(row -> switch (method) {
            case FISHBONE -> new FishboneItem(row.id(), row.category() == null ? null
                    : FishboneCategory.valueOf(row.category()), row.cause(), row.source());
            case FIVE_WHYS -> new WhyItem(row.id(), row.level(), row.question(), row.answer(), row.source());
            case FMEA -> new FmeaItem(row.id(), row.failureMode(), row.effect(), row.cause(), row.severity(),
                    row.occurrence(), row.detection(), row.source());
        }).toList();
        return RootCauseAnalysis.of(method, items);
    }

    private List<FlowAction> loadActions(String flowId) {
        List<ActionHead> actions = jdbc.query("""
                SELECT id, title, details, owner_id, due_date FROM flow_action
                WHERE flow_id = ? ORDER BY position
                """, (rs, row) -> new ActionHead(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getString(4), date(rs, "due_date")), flowId);
        return actions.stream().map(a -> new FlowAction(a.id(), a.title(), a.details(), a.ownerId(), a.dueDate(),
                jdbc.query("""
                        SELECT cause_id FROM flow_action_cause WHERE flow_id = ? AND action_id = ? ORDER BY position
                        """, (rs, row) -> rs.getString(1), flowId, a.id()))).toList();
    }

    private EffectivenessResult loadEffectiveness(String flowId) {
        List<ResultHead> heads = jdbc.query("""
                SELECT checked_on, conclusion FROM effectiveness_result WHERE flow_id = ?
                """, (rs, row) -> new ResultHead(date(rs, "checked_on"), rs.getString("conclusion")), flowId);
        if (heads.isEmpty()) return null;
        List<EffectivenessMeasure> measures = jdbc.query("""
                SELECT id, metric, before_value, after_value, lower_is_better
                FROM effectiveness_measure WHERE flow_id = ? ORDER BY position
                """, (rs, row) -> new EffectivenessMeasure(rs.getString(1), rs.getString(2), rs.getDouble(3),
                rs.getDouble(4), rs.getBoolean(5)), flowId);
        return new EffectivenessResult(measures, heads.getFirst().checkedOn(), heads.getFirst().conclusion());
    }

    private void deleteDetails(String flowId) {
        jdbc.update("DELETE FROM flow_action_cause WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_selection_group WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM confirmed_cause WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM root_cause_item WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM root_cause_analysis WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_selection WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM root_cause_state WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM effectiveness_measure WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM effectiveness_result WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_action WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM problem_group_problem WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM problem_group WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_problem WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_problem_column WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_pareto_weight WHERE flow_id = ?", flowId);
        jdbc.update("DELETE FROM flow_hypothesis_config WHERE flow_id = ?", flowId);
    }

    private static String rootCauseRole(CarFlow flow, String itemId) {
        if (itemId == null) return null;
        RootCauseState state = flow.rootCause();
        if (state != null && contains(state.current(), itemId)) return "CURRENT";
        if (state != null && contains(state.system(), itemId)) return "SYSTEM";
        throw new IllegalArgumentException("Confirmed cause references missing root-cause item: " + itemId);
    }

    private static boolean contains(RootCauseAnalysis analysis, String itemId) {
        return analysis != null && analysis.items().stream().anyMatch(item -> item.id().equals(itemId));
    }

    private static Date sqlDate(java.time.LocalDate value) {
        return value == null ? null : Date.valueOf(value);
    }

    private static java.time.LocalDate date(ResultSet rs, String column) throws SQLException {
        Date value = rs.getDate(column);
        return value == null ? null : value.toLocalDate();
    }

    private static String enumName(Enum<?> value) {
        return value == null ? null : value.name();
    }

    private record FlowHead(String id, String code, String title, CarLevel level, ScopeMode scopeMode,
                            java.time.LocalDate scopeFrom, java.time.LocalDate scopeTo, Technique technique,
                            boolean actionsConfirmed, int completedStep, long version, String createdBy,
                            OffsetDateTime createdAt, OffsetDateTime updatedAt) { }
    private record GroupHead(String id, String name, GroupOrigin origin) { }
    private record RootCauseStateHead(String generator, String note, OffsetDateTime generatedAt) { }
    private record RootItemRow(String id, ItemSource source, String category, String cause, Integer level,
                               String question, String answer, String failureMode, String effect,
                               Integer severity, Integer occurrence, Integer detection) { }
    private record ActionHead(String id, String title, String details, String ownerId, java.time.LocalDate dueDate) { }
    private record ResultHead(java.time.LocalDate checkedOn, String conclusion) { }
    private record LegacyFlowContent(String flowId, FlowContent content) { }
    private record FlowContent(List<FlowProblem> problems, List<String> columnOrder, List<ProblemGroup> groups,
                               FlowSelection selection, RootCauseState rootCause, List<ConfirmedCause> causes,
                               List<FlowAction> actions, EffectivenessResult effectiveness) {
        FlowContent {
            problems = problems == null ? List.of() : List.copyOf(problems);
            columnOrder = columnOrder == null ? List.of() : List.copyOf(columnOrder);
            groups = groups == null ? List.of() : List.copyOf(groups);
            causes = causes == null ? List.of() : List.copyOf(causes);
            actions = actions == null ? List.of() : List.copyOf(actions);
        }

        static FlowContent from(CarFlow f) {
            return new FlowContent(f.problems(), f.columnOrder(), f.groups(), f.selection(), f.rootCause(),
                    f.causes(), f.actions(), f.effectiveness());
        }
    }
}
