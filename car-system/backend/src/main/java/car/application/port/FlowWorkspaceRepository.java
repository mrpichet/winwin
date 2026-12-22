package car.application.port;

import car.domain.flow.FlowWorkspace;
import car.domain.flow.FlowWorkspace.ActionProposalRecord;
import car.domain.flow.FlowWorkspace.WorkspaceSummary;

import java.util.Map;

/**
 * Port สำหรับจัดเก็บและอ่านข้อมูลเชิงสัมพันธ์เพิ่มเติมของ CAR Flow (V7 tables).
 */
public interface FlowWorkspaceRepository {

    FlowWorkspace loadWorkspace(String flowId);

    Map<String, WorkspaceSummary> loadAllSummaries();

    FlowWorkspace saveWorkspace(String flowId, FlowWorkspace workspace);

    ActionProposalRecord loadActionProposal(String flowId, String apId);

    ActionProposalRecord saveActionProposal(String flowId, ActionProposalRecord record);

    void deleteWorkspace(String flowId);
}
