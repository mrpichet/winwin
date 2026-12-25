package car.domain.flow;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * โมเดลข้อมูลเชิงสัมพันธ์เพิ่มเติมของ CAR Flow (Step 1 metadata, Step 4 FMEA/Pick chart,
 * Step 6 CAR Information/Team Members/Fishbone/5 Whys/Summary Details/FMEA และ Action Proposals).
 */
public record FlowWorkspace(
        String categoryType,
        String problemType,
        String processCode,
        String product,
        String periodFrom,
        String periodTo,
        String singleProblemName,
        String singleProblemCategory,
        String singleProblemDescription,
        Integer singleProblemFrequency,
        List<String> selectedTechniques,
        String primaryTechnique,
        Integer paretoThreshold,
        BigDecimal histogramBinWidth,
        BigDecimal histogramBinMin,
        BigDecimal histogramBinMax,
        Map<String, Step4FmeaScore> step4FmeaScores,
        Map<String, String> step4PickAssignments,
        CarInformation carInfo,
        List<SelectedRcMethod> selectedRcMethods,
        List<FishboneDiagram> fishboneDiagrams,
        FiveWhysData fiveWhys,
        List<SummaryDetailRow> fishboneDetails,
        List<SummaryDetailRow> fiveWhysDetails,
        List<Step6FmeaRow> step6FmeaRows,
        List<ActionProposalRecord> actionProposals
) {
    public static FlowWorkspace empty() {
        return new FlowWorkspace(
                null, null, null, null, null, null,
                null, null, null, null,
                List.of("FMEA"), null,
                null, null, null, null,
                Map.of(), Map.of(),
                null, List.of(), List.of(), null,
                List.of(), List.of(), List.of(), List.of()
        );
    }

    public record WorkspaceSummary(
            String flowId,
            String categoryType,
            String problemType,
            String processCode,
            String product,
            String periodFrom,
            String periodTo,
            String singleProblemCategory,
            String carMeetingDate
    ) {
    }

    public record Step4FmeaScore(
            Integer severity,
            Integer occurrence,
            Integer detection,
            String processActivity
    ) {
        public Integer rpn() {
            if (severity == null || occurrence == null || detection == null) return null;
            return severity * occurrence * detection;
        }
    }

    public record TeamMember(
            String id,
            String name,
            String role
    ) {
    }

    public record CarInformation(
            String productProjectName,
            String carTopic,
            String issueId,
            String approvedBy,
            String approvedDate,
            String meetingDate,
            Integer attendeesCount,
            Integer durationMinutes,
            List<TeamMember> members
    ) {
    }

    public record SelectedRcMethod(
            String method,
            String generator,
            String note,
            String generatedAt
    ) {
    }

    public record FishboneCause(
            String id,
            String text,
            boolean highlighted
    ) {
    }

    public record FishboneBranch(
            String id,
            String side,
            String category,
            String label,
            List<FishboneCause> causes
    ) {
    }

    public record FishboneDiagram(
            String groupId,
            String categoryName,
            String effectText,
            List<FishboneBranch> branches
    ) {
    }

    public record FiveWhysStep(
            String id,
            String question,
            String answer,
            String groupId,
            String problemStatement
    ) {
    }

    public record FiveWhysData(
            String problemStatement,
            List<FiveWhysStep> steps
    ) {
    }

    public record SummaryDetailRow(
            String id,
            String topic,
            String category,
            String rootCause,
            String solution,
            String actionLevel,
            List<String> actionProposals,
            String actionStatus,
            String actionDate,
            String owner
    ) {
    }

    public record Step6FmeaRow(
            String id,
            String groupId,
            String processStep,
            String processActivity,
            String failureMode,
            String effect,
            int severity,
            String cause,
            int occurrence,
            int detection,
            List<String> actionProposals,
            Integer recalcSeverity,
            Integer recalcOccurrence,
            Integer recalcDetection
    ) {
        public int rpn() {
            return severity * occurrence * detection;
        }

        public Integer recalcRpn() {
            if (recalcSeverity == null || recalcOccurrence == null || recalcDetection == null) return null;
            return recalcSeverity * recalcOccurrence * recalcDetection;
        }
    }

    public record ActionProposalRecord(
            String apId,
            String actionProposalName,
            String originator,
            String problem,
            String problemDescription,
            String rootCause,
            String rootCauseCategory,
            String phaseOriginated,
            String phaseFound,
            String implementationStrategy,
            String stepOfActionProposal,
            String status
    ) {
        public static ActionProposalRecord blank(String apId) {
            return new ActionProposalRecord(
                    apId, "", "", "", "", "", "", "", "", "", "", "Open"
            );
        }
    }
}
