package car.api.controller;

import car.application.flow.FlowWorkspaceService;
import car.domain.flow.FlowWorkspace;
import car.domain.flow.FlowWorkspace.ActionProposalRecord;
import car.domain.flow.FlowWorkspace.WorkspaceSummary;
import jakarta.validation.constraints.Pattern;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * REST API สำหรับบันทึก/อ่านข้อมูลเชิงสัมพันธ์เพิ่มเติมของ CAR Flow (V7 tables).
 */
@RestController
@Validated
@RequestMapping("/api/v1/flows")
public class FlowWorkspaceController {

    private static final String ID = "^[A-Za-z0-9-]{1,60}$";
    private static final String AP_ID = "^[A-Za-z0-9#_-]{1,50}$";

    private final FlowWorkspaceService service;

    public FlowWorkspaceController(FlowWorkspaceService service) {
        this.service = service;
    }

    @GetMapping("/workspace-summaries")
    public Map<String, WorkspaceSummary> summaries() {
        return service.listSummaries();
    }

    @GetMapping("/{id}/workspace")
    public FlowWorkspace getWorkspace(@PathVariable @Pattern(regexp = ID) String id) {
        return service.getWorkspace(id);
    }

    @PutMapping("/{id}/workspace")
    public FlowWorkspace saveWorkspace(@PathVariable @Pattern(regexp = ID) String id,
                                       @RequestBody FlowWorkspace body) {
        return service.saveWorkspace(id, body);
    }

    @GetMapping("/{id}/action-proposals")
    public ActionProposalRecord getActionProposal(@PathVariable @Pattern(regexp = ID) String id,
                                                  @RequestParam @Pattern(regexp = AP_ID) String apId) {
        return service.getActionProposal(id, apId);
    }

    @PutMapping("/{id}/action-proposals")
    public ActionProposalRecord saveActionProposal(@PathVariable @Pattern(regexp = ID) String id,
                                                   @RequestParam @Pattern(regexp = AP_ID) String apId,
                                                   @RequestBody ActionProposalRecord body) {
        return service.saveActionProposal(id, apId, body);
    }
}
