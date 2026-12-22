package car.application.flow;

import car.application.port.FlowRepository;
import car.application.port.FlowWorkspaceRepository;
import car.domain.error.NotFoundException;
import car.domain.flow.FlowWorkspace;
import car.domain.flow.FlowWorkspace.ActionProposalRecord;
import car.domain.flow.FlowWorkspace.WorkspaceSummary;

import java.util.Map;

/**
 * Use case สำหรับอ่าน/บันทึกข้อมูลเชิงสัมพันธ์เพิ่มเติมของ CAR Flow (Step 1, 4, 6 และ Action Proposals).
 */
public class FlowWorkspaceService {

    private final FlowRepository flows;
    private final FlowWorkspaceRepository workspaces;

    public FlowWorkspaceService(FlowRepository flows, FlowWorkspaceRepository workspaces) {
        this.flows = flows;
        this.workspaces = workspaces;
    }

    public Map<String, WorkspaceSummary> listSummaries() {
        return workspaces.loadAllSummaries();
    }

    public FlowWorkspace getWorkspace(String flowId) {
        requireFlow(flowId);
        return workspaces.loadWorkspace(flowId);
    }

    public FlowWorkspace saveWorkspace(String flowId, FlowWorkspace workspace) {
        requireFlow(flowId);
        return workspaces.saveWorkspace(flowId, workspace == null ? FlowWorkspace.empty() : workspace);
    }

    public ActionProposalRecord getActionProposal(String flowId, String apId) {
        requireFlow(flowId);
        return workspaces.loadActionProposal(flowId, apId);
    }

    public ActionProposalRecord saveActionProposal(String flowId, String apId, ActionProposalRecord record) {
        requireFlow(flowId);
        ActionProposalRecord normalized = record == null
                ? ActionProposalRecord.blank(apId)
                : new ActionProposalRecord(
                apId,
                safe(record.actionProposalName()),
                safe(record.originator()),
                safe(record.problem()),
                safe(record.problemDescription()),
                safe(record.rootCause()),
                safe(record.rootCauseCategory()),
                safe(record.phaseOriginated()),
                safe(record.phaseFound()),
                safe(record.implementationStrategy()),
                safe(record.stepOfActionProposal()),
                record.status() == null || record.status().isBlank() ? "Open" : record.status()
        );
        return workspaces.saveActionProposal(flowId, normalized);
    }

    private void requireFlow(String flowId) {
        flows.findFlow(flowId)
                .orElseThrow(() -> new NotFoundException("ไม่พบ CAR Flow รหัส " + flowId));
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }
}
