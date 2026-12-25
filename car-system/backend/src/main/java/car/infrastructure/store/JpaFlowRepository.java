package car.infrastructure.store;

import car.application.port.FlowRepository;
import car.domain.error.NotFoundException;
import car.domain.error.VersionConflictException;
import car.domain.flow.CarFlow;
import car.domain.flow.CauseKind;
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
import car.infrastructure.store.JpaFlowEntities.FlowHead;
import car.infrastructure.store.JpaFlowEntities.FlowKey;
import car.infrastructure.store.JpaFlowEntities.FlowPair;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Component
public class JpaFlowRepository implements FlowRepository {
    private final JpaFlowDataRepository heads;
    private final EntityManager entityManager;

    public JpaFlowRepository(JpaFlowDataRepository heads, EntityManager entityManager) {
        this.heads = heads;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CarFlow> findFlow(String id) {
        return heads.findById(id).map(head -> toDomain(head, id));
    }

    @Override
    @Transactional(readOnly = true)
    public List<CarFlow> findAllFlows() {
        return heads.findAllByOrderByCreatedAtAscIdAsc().stream()
                .map(head -> toDomain(head, head.id)).toList();
    }

    @Override
    @Transactional
    public CarFlow insertFlow(CarFlow flow) {
        CarFlow stored = flow.toBuilder().version(1).build();
        entityManager.persist(toHead(stored));
        entityManager.flush();
        insertDetails(stored);
        return findFlow(stored.id()).orElseThrow();
    }

    @Override
    @Transactional
    public CarFlow updateFlow(CarFlow flow, long expectedVersion) {
        FlowHead current = heads.findById(flow.id())
                .orElseThrow(() -> new NotFoundException("ไม่พบ CAR Flow รหัส " + flow.id()));
        if (current.version != expectedVersion) {
            throw new VersionConflictException(expectedVersion, current.version);
        }
        CarFlow stored = flow.toBuilder().version(expectedVersion + 1).build();
        int updated = heads.updateExpected(stored.id(), stored.code(), stored.title(), stored.level().name(),
                stored.scope().mode().name(), stored.scope().from(), stored.scope().to(), stored.technique().name(),
                stored.actionsConfirmed(), stored.completedStep(), stored.version(), stored.updatedAt(), expectedVersion);
        if (updated == 0) throw versionConflictOrNotFound(stored.id(), expectedVersion);
        deleteDetails(stored.id());
        insertDetails(stored);
        return findFlow(stored.id()).orElseThrow();
    }

    @Override
    @Transactional
    public void deleteFlow(String id, long expectedVersion) {
        FlowHead current = heads.findById(id)
                .orElseThrow(() -> new NotFoundException("ไม่พบ CAR Flow รหัส " + id));
        if (current.version != expectedVersion) {
            throw new VersionConflictException(expectedVersion, current.version);
        }
        if (heads.reserveExpected(id, expectedVersion + 1, expectedVersion) == 0) {
            throw versionConflictOrNotFound(id, expectedVersion);
        }
        deleteWorkspaceDetails(id);
        deleteDetails(id);
        heads.deleteById(id);
    }

    @Transactional
    public void replaceAllFlows(List<CarFlow> replacement) {
        List<String> ids = heads.findAll().stream().map(head -> head.id).toList();
        ids.forEach(this::deleteWorkspaceDetails);
        ids.forEach(this::deleteDetails);
        heads.deleteAllInBatch();
        entityManager.clear();
        replacement.forEach(this::insertFlow);
    }

    @Transactional
    public int importLegacyFlows(List<CarFlow> flows) {
        if (heads.count() != 0) {
            throw new IllegalStateException("Cannot import legacy CAR Flows because JPA flow data is not empty");
        }
        for (CarFlow flow : flows) insertFlow(flow);
        return flows.size();
    }

    @Transactional(readOnly = true)
    public boolean isEmpty() {
        return heads.count() == 0;
    }

    private CarFlow toDomain(FlowHead head, String flowId) {
        List<String> projects = select("select e from JpaFlowProject e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.FlowProject.class, flowId).stream().map(row -> row.id.key).toList();
        List<JpaFlowEntities.FlowProblem> problemRows = select(
                "select e from JpaFlowProblem e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.FlowProblem.class, flowId);
        List<FlowProblem> problems = problemRows.stream().map(row -> new FlowProblem(row.id.key, row.name,
                row.category, row.projectCode, row.projectId, row.description, row.frequency, row.weight,
                row.metricValue, row.sourceFileName, row.sourceSheetName)).toList();
        List<String> columns = select(
                "select e from JpaFlowProblemColumn e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.FlowProblemColumn.class, flowId).stream().map(row -> row.id.key).toList();
        List<ProblemGroup> groups = loadGroups(flowId);
        FlowSelection selection = loadSelection(flowId);
        RootCauseState rootCause = loadRootCause(flowId);
        List<ConfirmedCause> causes = select(
                "select e from JpaConfirmedCause e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.ConfirmedCause.class, flowId).stream()
                .map(row -> new ConfirmedCause(row.id.key, row.text, CauseKind.valueOf(row.kind),
                        row.rootCauseItemId)).toList();
        List<FlowAction> actions = loadActions(flowId);
        EffectivenessResult effectiveness = loadEffectiveness(flowId);
        Technique technique = Technique.valueOf(head.technique);
        double alpha = technique == Technique.HYPOTHESIS
                ? select("select e from JpaFlowHypothesisConfig e where e.flowId = :id",
                        JpaFlowEntities.FlowHypothesisConfig.class, flowId).stream().findFirst()
                        .orElseThrow(() -> new IllegalStateException("Missing hypothesis config for flow " + flowId))
                        .alpha
                : car.domain.flow.ChiSquareTest.DEFAULT_ALPHA;
        Map<String, Double> weights = technique == Technique.PARETO
                ? select("select e from JpaFlowParetoWeight e where e.id.flowId = :id",
                        JpaFlowEntities.FlowParetoWeight.class, flowId).stream()
                        .collect(Collectors.toMap(row -> row.id.key, row -> row.weight, (a, b) -> b,
                                LinkedHashMap::new))
                : Map.of();
        FlowScope scope = new FlowScope(CarLevel.valueOf(head.level), ScopeMode.valueOf(head.scopeMode),
                projects, head.scopeFrom, head.scopeTo);
        return new CarFlow(head.id, head.code, head.title, scope, technique, alpha, problems, columns, groups,
                weights, selection, rootCause, causes, actions, head.actionsConfirmed, effectiveness,
                head.completedStep, head.version, head.createdBy, head.createdAt, head.updatedAt);
    }

    private List<ProblemGroup> loadGroups(String flowId) {
        List<JpaFlowEntities.ProblemGroup> groupRows = select(
                "select e from JpaProblemGroup e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.ProblemGroup.class, flowId);
        Map<String, List<String>> members = select(
                "select e from JpaProblemGroupProblem e where e.id.flowId = :id order by e.id.keyOne, e.position",
                JpaFlowEntities.ProblemGroupProblem.class, flowId).stream()
                .collect(Collectors.groupingBy(row -> row.id.keyOne, LinkedHashMap::new,
                        Collectors.mapping(row -> row.id.keyTwo, Collectors.toList())));
        return groupRows.stream().map(row -> new ProblemGroup(row.id.key, row.name,
                members.getOrDefault(row.id.key, List.of()), GroupOrigin.valueOf(row.origin))).toList();
    }

    private FlowSelection loadSelection(String flowId) {
        Optional<JpaFlowEntities.FlowSelection> row = select(
                "select e from JpaFlowSelection e where e.flowId = :id",
                JpaFlowEntities.FlowSelection.class, flowId).stream().findFirst();
        if (row.isEmpty()) return null;
        List<String> groupIds = select(
                "select e from JpaFlowSelectionGroup e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.FlowSelectionGroup.class, flowId).stream().map(item -> item.id.key).toList();
        return new FlowSelection(groupIds, row.get().recommendedGroupId,
                row.get().followsResult, row.get().reason);
    }

    private RootCauseState loadRootCause(String flowId) {
        Optional<JpaFlowEntities.RootCauseState> state = select(
                "select e from JpaRootCauseState e where e.flowId = :id",
                JpaFlowEntities.RootCauseState.class, flowId).stream().findFirst();
        if (state.isEmpty()) return null;
        Map<String, RootCauseAnalysis> analyses = new LinkedHashMap<>();
        for (JpaFlowEntities.RootCauseAnalysis row : select(
                "select e from JpaRootCauseAnalysis e where e.id.flowId = :id",
                JpaFlowEntities.RootCauseAnalysis.class, flowId)) {
            RootCauseMethodType method = RootCauseMethodType.valueOf(row.method);
            List<JpaFlowEntities.RootCauseItem> items = select(
                    "select e from JpaRootCauseItem e where e.id.flowId = :id and e.id.keyOne = :role order by e.position",
                    JpaFlowEntities.RootCauseItem.class, flowId, "role", row.id.key);
            analyses.put(row.id.key, toAnalysis(method, items));
        }
        JpaFlowEntities.RootCauseState value = state.get();
        return new RootCauseState(analyses.get("SYSTEM"), analyses.get("CURRENT"),
                value.generator == null ? null : ItemSource.valueOf(value.generator), value.note, value.generatedAt);
    }

    private static RootCauseAnalysis toAnalysis(RootCauseMethodType method,
                                                 List<JpaFlowEntities.RootCauseItem> rows) {
        List<car.domain.flow.rootcause.RootCauseItem> items = rows.stream().map(row -> switch (method) {
            case FISHBONE -> new FishboneItem(row.id.keyTwo,
                    row.category == null ? null : FishboneCategory.valueOf(row.category), row.cause,
                    ItemSource.valueOf(row.source));
            case FIVE_WHYS -> new WhyItem(row.id.keyTwo, row.level, row.question, row.answer,
                    ItemSource.valueOf(row.source));
            case FMEA -> new FmeaItem(row.id.keyTwo, row.failureMode, row.effect, row.cause, row.severity,
                    row.occurrence, row.detection, ItemSource.valueOf(row.source));
        }).map(item -> (car.domain.flow.rootcause.RootCauseItem) item).toList();
        return RootCauseAnalysis.of(method, items);
    }

    private List<FlowAction> loadActions(String flowId) {
        Map<String, List<String>> causeIds = select(
                "select e from JpaFlowActionCause e where e.id.flowId = :id order by e.id.keyOne, e.position",
                JpaFlowEntities.FlowActionCause.class, flowId).stream()
                .collect(Collectors.groupingBy(row -> row.id.keyOne, LinkedHashMap::new,
                        Collectors.mapping(row -> row.id.keyTwo, Collectors.toList())));
        return select("select e from JpaFlowAction e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.FlowAction.class, flowId).stream()
                .map(row -> new FlowAction(row.id.key, row.title, row.details, row.ownerId, row.dueDate,
                        causeIds.getOrDefault(row.id.key, List.of()))).toList();
    }

    private EffectivenessResult loadEffectiveness(String flowId) {
        Optional<JpaFlowEntities.EffectivenessResult> result = select(
                "select e from JpaEffectivenessResult e where e.flowId = :id",
                JpaFlowEntities.EffectivenessResult.class, flowId).stream().findFirst();
        if (result.isEmpty()) return null;
        List<EffectivenessMeasure> measures = select(
                "select e from JpaEffectivenessMeasure e where e.id.flowId = :id order by e.position",
                JpaFlowEntities.EffectivenessMeasure.class, flowId).stream()
                .map(row -> new EffectivenessMeasure(row.id.key, row.metric, row.beforeValue,
                        row.afterValue, row.lowerIsBetter)).toList();
        return new EffectivenessResult(measures, result.get().checkedOn, result.get().conclusion);
    }

    private void insertDetails(CarFlow flow) {
        String id = flow.id();
        for (int i = 0; i < flow.scope().projectCodes().size(); i++) {
            entityManager.persist(new JpaFlowEntities.FlowProject(id, flow.scope().projectCodes().get(i), i));
        }
        for (int i = 0; i < flow.problems().size(); i++) {
            FlowProblem problem = flow.problems().get(i);
            JpaFlowEntities.FlowProblem row = new JpaFlowEntities.FlowProblem();
            row.id = new FlowKey(id, problem.id());
            row.position = i;
            row.name = problem.name();
            row.category = problem.category();
            row.projectCode = problem.projectCode();
            row.projectId = problem.projectId();
            row.description = problem.description();
            row.frequency = problem.frequency();
            row.weight = problem.weight();
            row.metricValue = problem.metricValue();
            row.sourceFileName = problem.sourceFileName();
            row.sourceSheetName = problem.sourceSheetName();
            entityManager.persist(row);
        }
        for (int i = 0; i < flow.columnOrder().size(); i++) {
            entityManager.persist(new JpaFlowEntities.FlowProblemColumn(id, flow.columnOrder().get(i), i));
        }
        for (int i = 0; i < flow.groups().size(); i++) {
            ProblemGroup group = flow.groups().get(i);
            JpaFlowEntities.ProblemGroup row = new JpaFlowEntities.ProblemGroup();
            row.id = new FlowKey(id, group.id());
            row.position = i;
            row.name = group.name();
            row.origin = group.origin().name();
            entityManager.persist(row);
        }
        if (flow.selection() != null) {
            JpaFlowEntities.FlowSelection selection = new JpaFlowEntities.FlowSelection();
            selection.flowId = id;
            selection.recommendedGroupId = flow.selection().recommendedGroupId();
            selection.followsResult = flow.selection().followsResult();
            selection.reason = flow.selection().reason();
            entityManager.persist(selection);
        }
        if (flow.rootCause() != null) {
            JpaFlowEntities.RootCauseState state = new JpaFlowEntities.RootCauseState();
            state.flowId = id;
            state.generator = flow.rootCause().generator() == null ? null : flow.rootCause().generator().name();
            state.note = flow.rootCause().note();
            state.generatedAt = flow.rootCause().generatedAt();
            entityManager.persist(state);
        }
        for (int i = 0; i < flow.actions().size(); i++) {
            FlowAction action = flow.actions().get(i);
            JpaFlowEntities.FlowAction row = new JpaFlowEntities.FlowAction();
            row.id = new FlowKey(id, action.id());
            row.position = i;
            row.title = action.title();
            row.details = action.details();
            row.ownerId = action.ownerId();
            row.dueDate = action.dueDate();
            entityManager.persist(row);
        }
        if (flow.effectiveness() != null) {
            JpaFlowEntities.EffectivenessResult result = new JpaFlowEntities.EffectivenessResult();
            result.flowId = id;
            result.checkedOn = flow.effectiveness().checkedOn();
            result.conclusion = flow.effectiveness().conclusion();
            entityManager.persist(result);
        }
        if (flow.technique() == Technique.HYPOTHESIS) {
            JpaFlowEntities.FlowHypothesisConfig config = new JpaFlowEntities.FlowHypothesisConfig();
            config.flowId = id;
            config.alpha = flow.alpha();
            entityManager.persist(config);
        } else if (flow.technique() == Technique.PARETO) {
            flow.weights().forEach((groupId, weight) ->
                    entityManager.persist(new JpaFlowEntities.FlowParetoWeight(id, groupId, weight)));
        }
        entityManager.flush();

        flow.groups().forEach(group -> {
            for (int position = 0; position < group.problemIds().size(); position++) {
                entityManager.persist(new JpaFlowEntities.ProblemGroupProblem(id, group.id(),
                        group.problemIds().get(position), position));
            }
        });
        if (flow.selection() != null) {
            for (int position = 0; position < flow.selection().groupIds().size(); position++) {
                entityManager.persist(new JpaFlowEntities.FlowSelectionGroup(id,
                        flow.selection().groupIds().get(position), position));
            }
        }
        if (flow.rootCause() != null) {
            insertAnalysis(id, "SYSTEM", flow.rootCause().system());
            insertAnalysis(id, "CURRENT", flow.rootCause().current());
        }
        List<EffectivenessMeasure> measures = flow.effectiveness() == null
                ? List.of() : flow.effectiveness().measures();
        for (int position = 0; position < measures.size(); position++) {
            EffectivenessMeasure measure = measures.get(position);
            JpaFlowEntities.EffectivenessMeasure row = new JpaFlowEntities.EffectivenessMeasure();
            row.id = new FlowKey(id, measure.id());
            row.position = position;
            row.metric = measure.metric();
            row.beforeValue = measure.before();
            row.afterValue = measure.after();
            row.lowerIsBetter = measure.lowerIsBetter();
            entityManager.persist(row);
        }
        entityManager.flush();

        if (flow.rootCause() != null) entityManager.flush();
        List<ConfirmedCause> causes = flow.causes();
        for (int position = 0; position < causes.size(); position++) {
            ConfirmedCause cause = causes.get(position);
            JpaFlowEntities.ConfirmedCause row = new JpaFlowEntities.ConfirmedCause();
            row.id = new FlowKey(id, cause.id());
            row.position = position;
            row.text = cause.text();
            row.kind = cause.kind().name();
            row.rootCauseItemId = cause.rootCauseItemId();
            row.rootCauseAnalysisRole = rootCauseRole(flow, cause.rootCauseItemId());
            entityManager.persist(row);
        }
        entityManager.flush();

        for (FlowAction action : flow.actions()) {
            for (int position = 0; position < action.causeIds().size(); position++) {
                entityManager.persist(new JpaFlowEntities.FlowActionCause(id, action.id(),
                        action.causeIds().get(position), position));
            }
        }
        entityManager.flush();
    }

    private void insertAnalysis(String flowId, String role, RootCauseAnalysis analysis) {
        if (analysis == null) return;
        JpaFlowEntities.RootCauseAnalysis analysisRow = new JpaFlowEntities.RootCauseAnalysis();
        analysisRow.id = new FlowKey(flowId, role);
        analysisRow.method = analysis.method().name();
        entityManager.persist(analysisRow);
        entityManager.flush();
        for (int position = 0; position < analysis.items().size(); position++) {
            car.domain.flow.rootcause.RootCauseItem item = analysis.items().get(position);
            String category = item instanceof FishboneItem fishbone && fishbone.category() != null
                    ? fishbone.category().name() : null;
            String cause = item instanceof FishboneItem fishbone ? fishbone.cause()
                    : item instanceof FmeaItem fmea ? fmea.cause() : null;
            Integer level = item instanceof WhyItem why ? why.level() : null;
            String question = item instanceof WhyItem why ? why.question() : null;
            String answer = item instanceof WhyItem why ? why.answer() : null;
            String failureMode = item instanceof FmeaItem fmea ? fmea.failureMode() : null;
            String effect = item instanceof FmeaItem fmea ? fmea.effect() : null;
            Integer severity = item instanceof FmeaItem fmea ? fmea.severity() : null;
            Integer occurrence = item instanceof FmeaItem fmea ? fmea.occurrence() : null;
            Integer detection = item instanceof FmeaItem fmea ? fmea.detection() : null;
            entityManager.persist(new JpaFlowEntities.RootCauseItem(flowId, role, item.id(), position,
                    item.source().name(), category, cause, level, question, answer, failureMode, effect,
                    severity, occurrence, detection));
        }
    }

    private void deleteWorkspaceDetails(String flowId) {
        delete("delete from JpaFlowFishbone e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowFiveWhysStep e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowRcSummaryDetail e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowStep6Fmea e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowSelectedRcMethod e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowTeamMember e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowStep4PickChart e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowStep4Fmea e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowSelectedTechnique e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowActionProposal e where e.id.flowId = :id", flowId);
        entityManager.flush();
    }

    private void deleteDetails(String flowId) {
        delete("delete from JpaFlowActionCause e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowSelectionGroup e where e.id.flowId = :id", flowId);
        delete("delete from JpaConfirmedCause e where e.id.flowId = :id", flowId);
        delete("delete from JpaRootCauseItem e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowAction e where e.id.flowId = :id", flowId);
        delete("delete from JpaEffectivenessMeasure e where e.id.flowId = :id", flowId);
        delete("delete from JpaProblemGroupProblem e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowSelection e where e.flowId = :id", flowId);
        delete("delete from JpaRootCauseAnalysis e where e.id.flowId = :id", flowId);
        delete("delete from JpaRootCauseState e where e.flowId = :id", flowId);
        delete("delete from JpaEffectivenessResult e where e.flowId = :id", flowId);
        delete("delete from JpaProblemGroup e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowProblem e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowProblemColumn e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowParetoWeight e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowHypothesisConfig e where e.flowId = :id", flowId);
        delete("delete from JpaFlowProject e where e.id.flowId = :id", flowId);
        entityManager.flush();
    }

    private void delete(String query, String id) {
        entityManager.createQuery(query).setParameter("id", id).executeUpdate();
    }

    private <T> List<T> select(String query, Class<T> type, String flowId) {
        return entityManager.createQuery(query, type).setParameter("id", flowId).getResultList();
    }

    private <T> List<T> select(String query, Class<T> type, String flowId, String parameter, Object value) {
        return entityManager.createQuery(query, type).setParameter("id", flowId)
                .setParameter(parameter, value).getResultList();
    }

    private RuntimeException versionConflictOrNotFound(String id, long expectedVersion) {
        long current = heads.findById(id)
                .orElseThrow(() -> new NotFoundException("ไม่พบ CAR Flow รหัส " + id)).version;
        return new VersionConflictException(expectedVersion, current);
    }

    private static FlowHead toHead(CarFlow flow) {
        FlowHead head = new FlowHead();
        head.id = flow.id();
        head.code = flow.code();
        head.title = flow.title();
        head.level = flow.level().name();
        head.scopeMode = flow.scope().mode().name();
        head.scopeFrom = flow.scope().from();
        head.scopeTo = flow.scope().to();
        head.technique = flow.technique().name();
        head.actionsConfirmed = flow.actionsConfirmed();
        head.completedStep = flow.completedStep();
        head.version = flow.version();
        head.createdBy = flow.createdBy();
        head.createdAt = flow.createdAt();
        head.updatedAt = flow.updatedAt();
        return head;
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
}
