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
import car.infrastructure.store.JpaFlowWorkspaceEntities.FlowFishbone;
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
                    head.product,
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

        List<String> selectedTechniques = ensureFmeaFirst(select(
                "select e from JpaFlowSelectedTechnique e where e.id.flowId = :id order by e.position",
                FlowSelectedTechnique.class, flowId)
                .stream().map(e -> e.id.key).toList());

        Map<String, Step4FmeaScore> step4Fmea = new LinkedHashMap<>();
        for (FlowStep4Fmea row : select(
                "select e from JpaFlowStep4Fmea e where e.id.flowId = :id",
                FlowStep4Fmea.class, flowId)) {
            step4Fmea.put(row.id.key, new Step4FmeaScore(row.severity, row.occurrence, row.detection, safe(row.processActivity)));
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
                || head.approvedBy != null || head.approvedDate != null || head.carMeetingDate != null
                || head.meetingAttendees != null || head.meetingDurationMinutes != null || !members.isEmpty())
                ? new CarInformation(
                safe(head.carProductProjectName),
                safe(head.carTopic),
                safe(head.issueId),
                safe(head.approvedBy),
                formatDate(head.approvedDate) == null ? "" : formatDate(head.approvedDate),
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
                .stream().map(e -> new FiveWhysStep(e.id.key, e.question, e.answer, e.groupId, e.problemStatement))
                .toList();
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
                        safe(e.processActivity),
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
                head.product,
                formatDate(head.periodFrom),
                formatDate(head.periodTo),
                head.singleProblemName,
                head.singleProblemCategory,
                head.singleProblemDescription,
                head.singleProblemFrequency,
                selectedTechniques,
                head.primaryTechnique,
                head.paretoThreshold,
                head.histogramBinWidth,
                head.histogramBinMin,
                head.histogramBinMax,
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
        head.product = blankToNull(workspace.product());
        head.periodFrom = parseDate(workspace.periodFrom());
        head.periodTo = parseDate(workspace.periodTo());
        head.singleProblemName = blankToNull(workspace.singleProblemName());
        head.singleProblemCategory = blankToNull(workspace.singleProblemCategory());
        head.singleProblemDescription = blankToNull(workspace.singleProblemDescription());
        head.singleProblemFrequency = workspace.singleProblemFrequency();
        head.primaryTechnique = blankToNull(workspace.primaryTechnique());
        Integer pt = workspace.paretoThreshold();
        head.paretoThreshold = (pt != null && pt >= 1 && pt <= 99) ? pt : null;
        head.histogramBinWidth = (workspace.histogramBinWidth() != null
                && workspace.histogramBinWidth().signum() > 0)
                ? workspace.histogramBinWidth().setScale(3, java.math.RoundingMode.HALF_UP)
                : null;
        head.histogramBinMin = workspace.histogramBinMin() != null
                ? workspace.histogramBinMin().setScale(3, java.math.RoundingMode.HALF_UP)
                : null;
        head.histogramBinMax = workspace.histogramBinMax() != null
                ? workspace.histogramBinMax().setScale(3, java.math.RoundingMode.HALF_UP)
                : null;

        CarInformation carInfo = workspace.carInfo();
        if (carInfo != null) {
            head.carProductProjectName = blankToNull(carInfo.productProjectName());
            head.carTopic = blankToNull(carInfo.carTopic());
            head.issueId = blankToNull(carInfo.issueId());
            head.approvedBy = blankToNull(carInfo.approvedBy());
            head.approvedDate = parseDate(carInfo.approvedDate());
            head.carMeetingDate = parseDate(carInfo.meetingDate());
            head.meetingAttendees = carInfo.attendeesCount();
            head.meetingDurationMinutes = carInfo.durationMinutes();
        } else {
            head.carProductProjectName = null;
            head.carTopic = null;
            head.issueId = null;
            head.approvedBy = null;
            head.approvedDate = null;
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

        int techPos = 0;
        for (String tech : ensureFmeaFirst(workspace.selectedTechniques())) {
            entityManager.persist(new FlowSelectedTechnique(flowId, tech, techPos++));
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
                row.processActivity = blankToNull(entry.getValue().processActivity());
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
            int pos = 0;
            for (FishboneDiagram diagram : workspace.fishboneDiagrams()) {
                if (diagram == null || diagram.groupId() == null || diagram.groupId().isBlank()) continue;
                if (diagram.branches() == null) continue;
                for (FishboneBranch branch : diagram.branches()) {
                    if (branch == null || branch.id() == null || branch.id().isBlank()) continue;
                    String side = "bottom".equalsIgnoreCase(branch.side()) ? "bottom" : "top";
                    String category = safe(branch.category()).isBlank() ? "METHOD" : branch.category();
                    List<FishboneCause> causes = branch.causes() == null ? List.of() : branch.causes();
                    if (causes.isEmpty()) {
                        FlowFishbone row = new FlowFishbone();
                        row.id = new FlowKey(flowId, branch.id());
                        row.position = pos++;
                        row.groupId = diagram.groupId();
                        row.categoryName = safe(diagram.categoryName());
                        row.effectText = safe(diagram.effectText());
                        row.branchId = branch.id();
                        row.branchSide = side;
                        row.branchCategory = category;
                        row.branchLabel = safe(branch.label());
                        row.causeText = null;
                        row.highlighted = false;
                        entityManager.persist(row);
                    } else {
                        for (FishboneCause cause : causes) {
                            if (cause == null || cause.id() == null || cause.id().isBlank()) continue;
                            FlowFishbone row = new FlowFishbone();
                            row.id = new FlowKey(flowId, cause.id());
                            row.position = pos++;
                            row.groupId = diagram.groupId();
                            row.categoryName = safe(diagram.categoryName());
                            row.effectText = safe(diagram.effectText());
                            row.branchId = branch.id();
                            row.branchSide = side;
                            row.branchCategory = category;
                            row.branchLabel = safe(branch.label());
                            row.causeText = safe(cause.text());
                            row.highlighted = cause.highlighted();
                            entityManager.persist(row);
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
                row.groupId = blankToNull(step.groupId());
                row.problemStatement = blankToNull(step.problemStatement());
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
                row.processActivity = blankToNull(item.processActivity());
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
        delete("delete from JpaFlowFishbone e where e.id.flowId = :id", flowId);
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
        List<FlowFishbone> rows = select(
                "select e from JpaFlowFishbone e where e.id.flowId = :id order by e.position",
                FlowFishbone.class, flowId);
        if (rows.isEmpty()) return List.of();

        Map<String, FishboneDiagramAcc> diagrams = new LinkedHashMap<>();
        for (FlowFishbone row : rows) {
            FishboneDiagramAcc diag = diagrams.computeIfAbsent(row.groupId,
                    k -> new FishboneDiagramAcc(row.groupId, row.categoryName, row.effectText));
            FishboneBranchAcc branch = diag.branches.computeIfAbsent(row.branchId,
                    k -> new FishboneBranchAcc(row.branchId, row.branchSide, row.branchCategory, row.branchLabel));
            if (row.causeText != null) {
                branch.causes.add(new FishboneCause(row.id.key, row.causeText, row.highlighted));
            }
        }

        return diagrams.values().stream()
                .map(d -> new FishboneDiagram(
                        d.groupId,
                        d.categoryName,
                        d.effectText,
                        d.branches.values().stream()
                                .map(b -> new FishboneBranch(b.id, b.side, b.category, b.label, List.copyOf(b.causes)))
                                .toList()
                )).toList();
    }

    private static final class FishboneDiagramAcc {
        final String groupId;
        final String categoryName;
        final String effectText;
        final Map<String, FishboneBranchAcc> branches = new LinkedHashMap<>();

        FishboneDiagramAcc(String groupId, String categoryName, String effectText) {
            this.groupId = groupId;
            this.categoryName = categoryName;
            this.effectText = effectText;
        }
    }

    private static final class FishboneBranchAcc {
        final String id;
        final String side;
        final String category;
        final String label;
        final List<FishboneCause> causes = new ArrayList<>();

        FishboneBranchAcc(String id, String side, String category, String label) {
            this.id = id;
            this.side = side;
            this.category = category;
            this.label = label;
        }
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

    private static List<String> ensureFmeaFirst(List<String> techniques) {
        List<String> result = new ArrayList<>();
        result.add("FMEA");
        if (techniques != null) {
            for (String tech : techniques) {
                if (tech == null || tech.isBlank() || "FMEA".equals(tech) || result.contains(tech)) {
                    continue;
                }
                result.add(tech);
            }
        }
        return List.copyOf(result);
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
