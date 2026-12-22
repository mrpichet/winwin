package car.infrastructure.store;

import car.application.port.FlowWorkspaceRepository;
import car.domain.flow.FlowWorkspace;
import car.domain.flow.FlowWorkspace.ActionProposalRecord;
import car.domain.flow.FlowWorkspace.CarInformation;
import car.domain.flow.FlowWorkspace.FishboneBranch;
import car.domain.flow.FlowWorkspace.FishboneCause;
import car.domain.flow.FlowWorkspace.FishboneDiagram;
import car.domain.flow.FlowWorkspace.FiveWhysData;
import car.domain.flow.FlowWorkspace.FiveWhysStep;
import car.domain.flow.FlowWorkspace.SelectedRcMethod;
import car.domain.flow.FlowWorkspace.Step4FmeaScore;
import car.domain.flow.FlowWorkspace.Step6FmeaRow;
import car.domain.flow.FlowWorkspace.SummaryDetailRow;
import car.domain.flow.FlowWorkspace.TeamMember;
import car.domain.flow.FlowWorkspace.WorkspaceSummary;
import car.infrastructure.store.JpaFlowEntities.FlowHead;
import car.infrastructure.store.JpaFlowEntities.FlowKey;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowActionProposal;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowFishboneBranch;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowFishboneCause;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowFishboneDiagram;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowFiveWhysStep;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowRcSummaryDetail;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowSelectedRcMethod;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowSelectedTechnique;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowStep4Fmea;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowStep4PickChart;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowStep6Fmea;
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowTeamMember;
import car.infrastructure.store.JpaFlowWorkspaceEntities.SummaryDetailKey;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class JpaFlowWorkspaceRepository implements FlowWorkspaceRepository {

    private final JpaFlowDataRepository heads;
    private final EntityManager entityManager;

    public JpaFlowWorkspaceRepository(JpaFlowDataRepository heads, EntityManager entityManager) {
        this.heads = heads;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, WorkspaceSummary> loadAllSummaries() {
        Map<String, WorkspaceSummary> result = new LinkedHashMap<>();
        for (FlowHead head : heads.findAllByOrderByCreatedAtAscIdAsc()) {
            result.put(head.id, new WorkspaceSummary(
                    head.id,
                    head.categoryType,
                    head.problemType,
                    head.processCode,
                    formatDate(head.periodFrom),
                    formatDate(head.periodTo),
                    head.singleProblemCategory,
                    formatDate(head.carMeetingDate)
            ));
        }
        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public FlowWorkspace loadWorkspace(String flowId) {
        FlowHead head = heads.findById(flowId).orElse(null);
        if (head == null) return FlowWorkspace.empty();

        List<String> selectedTechniques = select(
                "select e from JpaFlowSelectedTechnique e where e.id.flowId = :id order by e.position",
                FlowSelectedTechnique.class, flowId)
                .stream().map(e -> e.id.key).toList();

        Map<String, Step4FmeaScore> step4Fmea = new LinkedHashMap<>();
        for (FlowStep4Fmea row : select(
                "select e from JpaFlowStep4Fmea e where e.id.flowId = :id",
                FlowStep4Fmea.class, flowId)) {
            step4Fmea.put(row.id.key, new Step4FmeaScore(row.severity, row.occurrence, row.detection));
        }

        Map<String, String> step4Pick = new LinkedHashMap<>();
        for (FlowStep4PickChart row : select(
                "select e from JpaFlowStep4PickChart e where e.id.flowId = :id",
                FlowStep4PickChart.class, flowId)) {
            step4Pick.put(row.id.key, row.quadrant);
        }

        List<TeamMember> members = select(
                "select e from JpaFlowTeamMember e where e.id.flowId = :id order by e.position",
                FlowTeamMember.class, flowId)
                .stream().map(e -> new TeamMember(e.id.key, e.memberName, e.memberRole)).toList();

        CarInformation carInfo = (head.carProductProjectName != null || head.carTopic != null || head.issueId != null
                || head.carMeetingDate != null || head.meetingAttendees != null || head.meetingDurationMinutes != null
                || !members.isEmpty())
                ? new CarInformation(
                safe(head.carProductProjectName),
                safe(head.carTopic),
                safe(head.issueId),
                formatDate(head.carMeetingDate) == null ? "" : formatDate(head.carMeetingDate),
                head.meetingAttendees,
                head.meetingDurationMinutes,
                members
        ) : null;

        List<SelectedRcMethod> selectedRcMethods = select(
                "select e from JpaFlowSelectedRcMethod e where e.id.flowId = :id order by e.position",
                FlowSelectedRcMethod.class, flowId)
                .stream().map(e -> new SelectedRcMethod(e.id.key, e.generator, e.note, e.generatedAt)).toList();

        List<FishboneDiagram> fishboneDiagrams = loadFishboneDiagrams(flowId);

        List<FiveWhysStep> fiveWhysSteps = select(
                "select e from JpaFlowFiveWhysStep e where e.id.flowId = :id order by e.position",
                FlowFiveWhysStep.class, flowId)
                .stream().map(e -> new FiveWhysStep(e.id.key, e.question, e.answer)).toList();
        FiveWhysData fiveWhys = (head.fiveWhysProblemStatement != null || !fiveWhysSteps.isEmpty())
                ? new FiveWhysData(safe(head.fiveWhysProblemStatement), fiveWhysSteps)
                : null;

        List<SummaryDetailRow> fishboneDetails = loadSummaryDetails(flowId, "FISHBONE");
        List<SummaryDetailRow> fiveWhysDetails = loadSummaryDetails(flowId, "FIVE_WHYS");

        List<Step6FmeaRow> step6FmeaRows = select(
                "select e from JpaFlowStep6Fmea e where e.id.flowId = :id order by e.position",
                FlowStep6Fmea.class, flowId)
                .stream().map(e -> new Step6FmeaRow(
                        e.id.key,
                        e.groupId,
                        e.processStep,
                        e.failureMode,
                        e.effect,
                        e.severity,
                        e.cause,
                        e.occurrence,
                        e.detection,
                        splitCsv(e.actionProposals),
                        e.recalcSeverity,
                        e.recalcOccurrence,
                        e.recalcDetection
                )).toList();

        List<ActionProposalRecord> actionProposals = select(
                "select e from JpaFlowActionProposal e where e.id.flowId = :id order by e.id.key",
                FlowActionProposal.class, flowId)
                .stream().map(JpaFlowWorkspaceRepository::toActionProposalRecord).toList();

        return new FlowWorkspace(
                head.categoryType,
                head.problemType,
                head.processCode,
                formatDate(head.periodFrom),
                formatDate(head.periodTo),
                head.singleProblemName,
                head.singleProblemCategory,
                head.singleProblemDescription,
                head.singleProblemFrequency,
                selectedTechniques,
                head.primaryTechnique,
                step4Fmea,
                step4Pick,
                carInfo,
                selectedRcMethods,
                fishboneDiagrams,
                fiveWhys,
                fishboneDetails,
                fiveWhysDetails,
                step6FmeaRows,
                actionProposals
        );
    }

    @Override
    @Transactional
    public FlowWorkspace saveWorkspace(String flowId, FlowWorkspace workspace) {
        FlowHead head = heads.findById(flowId).orElseThrow();
        head.categoryType = blankToNull(workspace.categoryType());
        head.problemType = blankToNull(workspace.problemType());
        head.processCode = blankToNull(workspace.processCode());
        head.periodFrom = parseDate(workspace.periodFrom());
        head.periodTo = parseDate(workspace.periodTo());
        head.singleProblemName = blankToNull(workspace.singleProblemName());
        head.singleProblemCategory = blankToNull(workspace.singleProblemCategory());
        head.singleProblemDescription = blankToNull(workspace.singleProblemDescription());
        head.singleProblemFrequency = workspace.singleProblemFrequency();
        head.primaryTechnique = blankToNull(workspace.primaryTechnique());

        CarInformation carInfo = workspace.carInfo();
        if (carInfo != null) {
            head.carProductProjectName = blankToNull(carInfo.productProjectName());
            head.carTopic = blankToNull(carInfo.carTopic());
            head.issueId = blankToNull(carInfo.issueId());
            head.carMeetingDate = parseDate(carInfo.meetingDate());
            head.meetingAttendees = carInfo.attendeesCount();
            head.meetingDurationMinutes = carInfo.durationMinutes();
        } else {
            head.carProductProjectName = null;
            head.carTopic = null;
            head.issueId = null;
            head.carMeetingDate = null;
            head.meetingAttendees = null;
            head.meetingDurationMinutes = null;
        }

        head.fiveWhysProblemStatement = workspace.fiveWhys() != null
                ? blankToNull(workspace.fiveWhys().problemStatement())
                : null;
        entityManager.merge(head);
        entityManager.flush();

        // Replace relational child tables cleanly (preserve flow_action_proposal unless explicitly supplied)
        deleteWorkspaceChildren(flowId, workspace.actionProposals() != null && !workspace.actionProposals().isEmpty());

        if (workspace.selectedTechniques() != null) {
            int pos = 0;
            for (String tech : workspace.selectedTechniques().stream().distinct().toList()) {
                if (tech == null || tech.isBlank()) continue;
                entityManager.persist(new FlowSelectedTechnique(flowId, tech, pos++));
            }
        }

        if (workspace.step4FmeaScores() != null) {
            for (Map.Entry<String, Step4FmeaScore> entry : workspace.step4FmeaScores().entrySet()) {
                if (entry.getKey() == null || entry.getKey().isBlank() || entry.getValue() == null) continue;
                FlowStep4Fmea row = new FlowStep4Fmea();
                row.id = new FlowKey(flowId, entry.getKey());
                row.severity = entry.getValue().severity();
                row.occurrence = entry.getValue().occurrence();
                row.detection = entry.getValue().detection();
                row.rpn = entry.getValue().rpn();
                entityManager.persist(row);
            }
        }

        if (workspace.step4PickAssignments() != null) {
            for (Map.Entry<String, String> entry : workspace.step4PickAssignments().entrySet()) {
                if (entry.getKey() == null || entry.getKey().isBlank() || entry.getValue() == null || entry.getValue().isBlank()) {
                    continue;
                }
                entityManager.persist(new FlowStep4PickChart(flowId, entry.getKey(), entry.getValue()));
            }
        }

        if (carInfo != null && carInfo.members() != null) {
            int pos = 0;
            for (TeamMember member : carInfo.members()) {
                if (member == null || member.id() == null || member.id().isBlank()) continue;
                FlowTeamMember row = new FlowTeamMember();
                row.id = new FlowKey(flowId, member.id());
                row.position = pos++;
                row.memberName = safe(member.name());
                row.memberRole = safe(member.role());
                entityManager.persist(row);
            }
        }

        if (workspace.selectedRcMethods() != null) {
            int pos = 0;
            for (SelectedRcMethod method : workspace.selectedRcMethods()) {
                if (method == null || method.method() == null || method.method().isBlank()) continue;
                FlowSelectedRcMethod row = new FlowSelectedRcMethod();
                row.id = new FlowKey(flowId, method.method());
                row.position = pos++;
                row.generator = blankToNull(method.generator());
                row.note = blankToNull(method.note());
                row.generatedAt = blankToNull(method.generatedAt());
                entityManager.persist(row);
            }
        }

        if (workspace.fishboneDiagrams() != null) {
            int diagPos = 0;
            for (FishboneDiagram diagram : workspace.fishboneDiagrams()) {
                if (diagram == null || diagram.groupId() == null || diagram.groupId().isBlank()) continue;
                FlowFishboneDiagram diagRow = new FlowFishboneDiagram();
                diagRow.id = new FlowKey(flowId, diagram.groupId());
                diagRow.position = diagPos++;
                diagRow.categoryName = safe(diagram.categoryName());
                diagRow.effectText = safe(diagram.effectText());
                entityManager.persist(diagRow);
                entityManager.flush();

                if (diagram.branches() != null) {
                    int branchPos = 0;
                    for (FishboneBranch branch : diagram.branches()) {
                        if (branch == null || branch.id() == null || branch.id().isBlank()) continue;
                        FlowFishboneBranch branchRow = new FlowFishboneBranch();
                        branchRow.id = new FlowKey(flowId, branch.id());
                        branchRow.groupId = diagram.groupId();
                        branchRow.position = branchPos++;
                        branchRow.side = "bottom".equalsIgnoreCase(branch.side()) ? "bottom" : "top";
                        branchRow.category = safe(branch.category()).isBlank() ? "METHOD" : branch.category();
                        branchRow.label = safe(branch.label());
                        entityManager.persist(branchRow);
                        entityManager.flush();

                        if (branch.causes() != null) {
                            int causePos = 0;
                            for (FishboneCause cause : branch.causes()) {
                                if (cause == null || cause.id() == null || cause.id().isBlank()) continue;
                                FlowFishboneCause causeRow = new FlowFishboneCause();
                                causeRow.id = new FlowKey(flowId, cause.id());
                                causeRow.branchId = branch.id();
                                causeRow.position = causePos++;
                                causeRow.causeText = safe(cause.text());
                                causeRow.highlighted = cause.highlighted();
                                entityManager.persist(causeRow);
                            }
                        }
                    }
                }
            }
        }

        if (workspace.fiveWhys() != null && workspace.fiveWhys().steps() != null) {
            int pos = 0;
            for (FiveWhysStep step : workspace.fiveWhys().steps()) {
                if (step == null || step.id() == null || step.id().isBlank()) continue;
                FlowFiveWhysStep row = new FlowFiveWhysStep();
                row.id = new FlowKey(flowId, step.id());
                row.position = pos++;
                row.question = safe(step.question());
                row.answer = safe(step.answer());
                entityManager.persist(row);
            }
        }

        persistSummaryDetails(flowId, "FISHBONE", workspace.fishboneDetails());
        persistSummaryDetails(flowId, "FIVE_WHYS", workspace.fiveWhysDetails());

        if (workspace.step6FmeaRows() != null) {
            int pos = 0;
            for (Step6FmeaRow item : workspace.step6FmeaRows()) {
                if (item == null || item.id() == null || item.id().isBlank()) continue;
                FlowStep6Fmea row = new FlowStep6Fmea();
                row.id = new FlowKey(flowId, item.id());
                row.position = pos++;
                row.groupId = blankToNull(item.groupId());
                row.processStep = safe(item.processStep());
                row.failureMode = safe(item.failureMode());
                row.effect = safe(item.effect());
                row.severity = item.severity();
                row.cause = safe(item.cause());
                row.occurrence = item.occurrence();
                row.detection = item.detection();
                row.rpn = item.rpn();
                row.actionProposals = joinCsv(item.actionProposals());
                row.recalcSeverity = item.recalcSeverity();
                row.recalcOccurrence = item.recalcOccurrence();
                row.recalcDetection = item.recalcDetection();
                row.recalcRpn = item.recalcRpn();
                entityManager.persist(row);
            }
        }

        if (workspace.actionProposals() != null && !workspace.actionProposals().isEmpty()) {
            for (ActionProposalRecord ap : workspace.actionProposals()) {
                if (ap == null || ap.apId() == null || ap.apId().isBlank()) continue;
                entityManager.persist(toActionProposalEntity(flowId, ap));
            }
        }

        entityManager.flush();
        return loadWorkspace(flowId);
    }

    @Override
    @Transactional(readOnly = true)
    public ActionProposalRecord loadActionProposal(String flowId, String apId) {
        FlowActionProposal entity = entityManager.find(FlowActionProposal.class, new FlowKey(flowId, apId));
        return entity == null ? ActionProposalRecord.blank(apId) : toActionProposalRecord(entity);
    }

    @Override
    @Transactional
    public ActionProposalRecord saveActionProposal(String flowId, ActionProposalRecord record) {
        FlowActionProposal entity = toActionProposalEntity(flowId, record);
        entityManager.merge(entity);
        entityManager.flush();
        return loadActionProposal(flowId, record.apId());
    }

    @Override
    @Transactional
    public void deleteWorkspace(String flowId) {
        deleteWorkspaceChildren(flowId, true);
    }

    private void deleteWorkspaceChildren(String flowId, boolean includeActionProposals) {
        delete("delete from JpaFlowFishboneCause e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowFishboneBranch e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowFishboneDiagram e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowFiveWhysStep e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowRcSummaryDetail e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowStep6Fmea e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowSelectedRcMethod e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowTeamMember e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowStep4PickChart e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowStep4Fmea e where e.id.flowId = :id", flowId);
        delete("delete from JpaFlowSelectedTechnique e where e.id.flowId = :id", flowId);
        if (includeActionProposals) {
            delete("delete from JpaFlowActionProposal e where e.id.flowId = :id", flowId);
        }
        entityManager.flush();
    }

    private List<FishboneDiagram> loadFishboneDiagrams(String flowId) {
        List<FlowFishboneDiagram> diagrams = select(
                "select e from JpaFlowFishboneDiagram e where e.id.flowId = :id order by e.position",
                FlowFishboneDiagram.class, flowId);
        if (diagrams.isEmpty()) return List.of();

        List<FlowFishboneBranch> branches = select(
                "select e from JpaFlowFishboneBranch e where e.id.flowId = :id order by e.position",
                FlowFishboneBranch.class, flowId);
        List<FlowFishboneCause> causes = select(
                "select e from JpaFlowFishboneCause e where e.id.flowId = :id order by e.position",
                FlowFishboneCause.class, flowId);

        Map<String, List<FishboneCause>> causesByBranch = new LinkedHashMap<>();
        for (FlowFishboneCause c : causes) {
            causesByBranch.computeIfAbsent(c.branchId, k -> new ArrayList<>())
                    .add(new FishboneCause(c.id.key, c.causeText, c.highlighted));
        }

        Map<String, List<FishboneBranch>> branchesByGroup = new LinkedHashMap<>();
        for (FlowFishboneBranch b : branches) {
            branchesByGroup.computeIfAbsent(b.groupId, k -> new ArrayList<>())
                    .add(new FishboneBranch(
                            b.id.key,
                            b.side,
                            b.category,
                            b.label,
                            causesByBranch.getOrDefault(b.id.key, List.of())
                    ));
        }

        return diagrams.stream().map(d -> new FishboneDiagram(
                d.id.key,
                d.categoryName,
                d.effectText,
                branchesByGroup.getOrDefault(d.id.key, List.of())
        )).toList();
    }

    private List<SummaryDetailRow> loadSummaryDetails(String flowId, String methodType) {
        return entityManager.createQuery(
                        "select e from JpaFlowRcSummaryDetail e where e.id.flowId = :id and e.id.methodType = :method order by e.position",
                        FlowRcSummaryDetail.class)
                .setParameter("id", flowId)
                .setParameter("method", methodType)
                .getResultList()
                .stream()
                .map(e -> new SummaryDetailRow(
                        e.id.id,
                        e.topic,
                        e.category,
                        e.rootCause,
                        e.solution,
                        e.actionLevel,
                        splitCsv(e.actionProposals),
                        e.actionStatus,
                        safe(e.actionDate),
                        safe(e.ownerName)
                )).toList();
    }

    private void persistSummaryDetails(String flowId, String methodType, List<SummaryDetailRow> rows) {
        if (rows == null) return;
        int pos = 0;
        for (SummaryDetailRow item : rows) {
            if (item == null || item.id() == null || item.id().isBlank()) continue;
            FlowRcSummaryDetail row = new FlowRcSummaryDetail();
            row.id = new SummaryDetailKey(flowId, methodType, item.id());
            row.position = pos++;
            row.topic = safe(item.topic());
            row.category = safe(item.category());
            row.rootCause = safe(item.rootCause());
            row.solution = safe(item.solution());
            row.actionLevel = safe(item.actionLevel()).isBlank() ? "Organization" : item.actionLevel();
            row.actionProposals = joinCsv(item.actionProposals());
            row.actionStatus = safe(item.actionStatus()).isBlank() ? "Open" : item.actionStatus();
            row.actionDate = blankToNull(item.actionDate());
            row.ownerName = blankToNull(item.owner());
            entityManager.persist(row);
        }
    }

    private static ActionProposalRecord toActionProposalRecord(FlowActionProposal e) {
        return new ActionProposalRecord(
                e.id.key,
                e.actionProposalName,
                e.originator,
                e.problem,
                e.problemDescription,
                e.rootCause,
                e.rootCauseCategory,
                e.phaseOriginated,
                e.phaseFound,
                e.implementationStrategy,
                e.stepOfActionProposal,
                e.status
        );
    }

    private static FlowActionProposal toActionProposalEntity(String flowId, ActionProposalRecord record) {
        FlowActionProposal e = new FlowActionProposal();
        e.id = new FlowKey(flowId, record.apId());
        e.actionProposalName = safe(record.actionProposalName());
        e.originator = safe(record.originator());
        e.problem = safe(record.problem());
        e.problemDescription = safe(record.problemDescription());
        e.rootCause = safe(record.rootCause());
        e.rootCauseCategory = safe(record.rootCauseCategory());
        e.phaseOriginated = safe(record.phaseOriginated());
        e.phaseFound = safe(record.phaseFound());
        e.implementationStrategy = safe(record.implementationStrategy());
        e.stepOfActionProposal = safe(record.stepOfActionProposal());
        e.status = safe(record.status()).isBlank() ? "Open" : record.status();
        return e;
    }

    private void delete(String query, String id) {
        entityManager.createQuery(query).setParameter("id", id).executeUpdate();
    }

    private <T> List<T> select(String query, Class<T> type, String flowId) {
        return entityManager.createQuery(query, type).setParameter("id", flowId).getResultList();
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static LocalDate parseDate(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return LocalDate.parse(raw.trim());
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String formatDate(LocalDate date) {
        return date == null ? null : date.toString();
    }

    private static List<String> splitCsv(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private static String joinCsv(List<String> items) {
        if (items == null || items.isEmpty()) return null;
        String joined = items.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .distinct()
                .collect(Collectors.joining(","));
        return joined.isEmpty() ? null : joined;
    }
}
