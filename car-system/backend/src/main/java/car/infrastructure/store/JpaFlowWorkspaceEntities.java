package car.infrastructure.store;

import car.infrastructure.store.JpaFlowEntities.FlowKey;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.AttributeOverrides;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.io.Serializable;
import java.util.Objects;

/**
 * JPA entities สำหรับตารางเชิงสัมพันธ์เพิ่มเติมของ CAR Flow (V7).
 */
public final class JpaFlowWorkspaceEntities {
    private JpaFlowWorkspaceEntities() {
    }

    @Embeddable
    public static class SummaryDetailKey implements Serializable {
        @Column(name = "flow_id", nullable = false, length = 100)
        public String flowId;
        @Column(name = "method_type", nullable = false, length = 20)
        public String methodType;
        @Column(name = "id", nullable = false, length = 100)
        public String id;

        public SummaryDetailKey() {
        }

        public SummaryDetailKey(String flowId, String methodType, String id) {
            this.flowId = flowId;
            this.methodType = methodType;
            this.id = id;
        }

        @Override
        public boolean equals(Object other) {
            return this == other || other instanceof SummaryDetailKey that
                    && Objects.equals(flowId, that.flowId)
                    && Objects.equals(methodType, that.methodType)
                    && Objects.equals(id, that.id);
        }

        @Override
        public int hashCode() {
            return Objects.hash(flowId, methodType, id);
        }
    }

    @Entity(name = "JpaFlowSelectedTechnique")
    @Table(name = "flow_selected_technique")
    public static class FlowSelectedTechnique {
        @EmbeddedId
        @AttributeOverrides({
                @AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @AttributeOverride(name = "key", column = @Column(name = "technique"))
        })
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;

        protected FlowSelectedTechnique() {
        }

        public FlowSelectedTechnique(String flowId, String technique, int position) {
            this.id = new FlowKey(flowId, technique);
            this.position = position;
        }
    }

    @Entity(name = "JpaFlowStep4Fmea")
    @Table(name = "flow_step4_fmea")
    public static class FlowStep4Fmea {
        @EmbeddedId
        @AttributeOverrides({
                @AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @AttributeOverride(name = "key", column = @Column(name = "group_id"))
        })
        public FlowKey id;
        @Column(name = "severity")
        public Integer severity;
        @Column(name = "occurrence")
        public Integer occurrence;
        @Column(name = "detection")
        public Integer detection;
        @Column(name = "rpn")
        public Integer rpn;

        protected FlowStep4Fmea() {
        }
    }

    @Entity(name = "JpaFlowStep4PickChart")
    @Table(name = "flow_step4_pick_chart")
    public static class FlowStep4PickChart {
        @EmbeddedId
        @AttributeOverrides({
                @AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @AttributeOverride(name = "key", column = @Column(name = "group_id"))
        })
        public FlowKey id;
        @Column(name = "quadrant", nullable = false, length = 30)
        public String quadrant;

        protected FlowStep4PickChart() {
        }

        public FlowStep4PickChart(String flowId, String groupId, String quadrant) {
            this.id = new FlowKey(flowId, groupId);
            this.quadrant = quadrant;
        }
    }

    @Entity(name = "JpaFlowTeamMember")
    @Table(name = "flow_team_member")
    public static class FlowTeamMember {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "member_name", nullable = false, length = 300)
        public String memberName;
        @Column(name = "member_role", nullable = false, length = 300)
        public String memberRole;

        protected FlowTeamMember() {
        }
    }

    @Entity(name = "JpaFlowSelectedRcMethod")
    @Table(name = "flow_selected_rc_method")
    public static class FlowSelectedRcMethod {
        @EmbeddedId
        @AttributeOverrides({
                @AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @AttributeOverride(name = "key", column = @Column(name = "method"))
        })
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "generator", length = 30)
        public String generator;
        @Column(name = "note", columnDefinition = "nvarchar(max)")
        public String note;
        @Column(name = "generated_at", length = 60)
        public String generatedAt;

        protected FlowSelectedRcMethod() {
        }
    }

    @Entity(name = "JpaFlowFishboneDiagram")
    @Table(name = "flow_fishbone_diagram")
    public static class FlowFishboneDiagram {
        @EmbeddedId
        @AttributeOverrides({
                @AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @AttributeOverride(name = "key", column = @Column(name = "group_id"))
        })
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "category_name", nullable = false, length = 500)
        public String categoryName;
        @Column(name = "effect_text", nullable = false, length = 1000)
        public String effectText;

        protected FlowFishboneDiagram() {
        }
    }

    @Entity(name = "JpaFlowFishboneBranch")
    @Table(name = "flow_fishbone_branch")
    public static class FlowFishboneBranch {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "group_id", nullable = false, length = 100)
        public String groupId;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "side", nullable = false, length = 10)
        public String side;
        @Column(name = "category", nullable = false, length = 30)
        public String category;
        @Column(name = "label", nullable = false, length = 300)
        public String label;

        protected FlowFishboneBranch() {
        }
    }

    @Entity(name = "JpaFlowFishboneCause")
    @Table(name = "flow_fishbone_cause")
    public static class FlowFishboneCause {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "branch_id", nullable = false, length = 100)
        public String branchId;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "cause_text", nullable = false, columnDefinition = "nvarchar(max)")
        public String causeText;
        @Column(name = "highlighted", nullable = false)
        public boolean highlighted;

        protected FlowFishboneCause() {
        }
    }

    @Entity(name = "JpaFlowFiveWhysStep")
    @Table(name = "flow_five_whys_step")
    public static class FlowFiveWhysStep {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "question", nullable = false, length = 500)
        public String question;
        @Column(name = "answer", nullable = false, columnDefinition = "nvarchar(max)")
        public String answer;

        protected FlowFiveWhysStep() {
        }
    }

    @Entity(name = "JpaFlowRcSummaryDetail")
    @Table(name = "flow_rc_summary_detail")
    public static class FlowRcSummaryDetail {
        @EmbeddedId
        public SummaryDetailKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "topic", nullable = false, length = 500)
        public String topic;
        @Column(name = "category", nullable = false, length = 300)
        public String category;
        @Column(name = "root_cause", nullable = false, columnDefinition = "nvarchar(max)")
        public String rootCause;
        @Column(name = "solution", nullable = false, columnDefinition = "nvarchar(max)")
        public String solution;
        @Column(name = "action_level", nullable = false, length = 50)
        public String actionLevel;
        @Column(name = "action_proposals", length = 500)
        public String actionProposals;
        @Column(name = "action_status", nullable = false, length = 30)
        public String actionStatus;
        @Column(name = "action_date", length = 30)
        public String actionDate;
        @Column(name = "owner_name", length = 300)
        public String ownerName;

        protected FlowRcSummaryDetail() {
        }
    }

    @Entity(name = "JpaFlowStep6Fmea")
    @Table(name = "flow_step6_fmea")
    public static class FlowStep6Fmea {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "group_id", length = 100)
        public String groupId;
        @Column(name = "process_step", nullable = false, length = 500)
        public String processStep;
        @Column(name = "failure_mode", nullable = false, columnDefinition = "nvarchar(max)")
        public String failureMode;
        @Column(name = "effect", nullable = false, columnDefinition = "nvarchar(max)")
        public String effect;
        @Column(name = "severity", nullable = false)
        public int severity;
        @Column(name = "cause", nullable = false, columnDefinition = "nvarchar(max)")
        public String cause;
        @Column(name = "occurrence", nullable = false)
        public int occurrence;
        @Column(name = "detection", nullable = false)
        public int detection;
        @Column(name = "rpn", nullable = false)
        public int rpn;
        @Column(name = "action_proposals", length = 500)
        public String actionProposals;
        @Column(name = "recalc_severity")
        public Integer recalcSeverity;
        @Column(name = "recalc_occurrence")
        public Integer recalcOccurrence;
        @Column(name = "recalc_detection")
        public Integer recalcDetection;
        @Column(name = "recalc_rpn")
        public Integer recalcRpn;

        protected FlowStep6Fmea() {
        }
    }

    @Entity(name = "JpaFlowActionProposal")
    @Table(name = "flow_action_proposal")
    public static class FlowActionProposal {
        @EmbeddedId
        @AttributeOverrides({
                @AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @AttributeOverride(name = "key", column = @Column(name = "ap_id"))
        })
        public FlowKey id;
        @Column(name = "action_proposal_name", nullable = false, length = 500)
        public String actionProposalName;
        @Column(name = "originator", nullable = false, length = 300)
        public String originator;
        @Column(name = "problem", nullable = false, columnDefinition = "nvarchar(max)")
        public String problem;
        @Column(name = "problem_description", nullable = false, columnDefinition = "nvarchar(max)")
        public String problemDescription;
        @Column(name = "root_cause", nullable = false, columnDefinition = "nvarchar(max)")
        public String rootCause;
        @Column(name = "root_cause_category", nullable = false, length = 300)
        public String rootCauseCategory;
        @Column(name = "phase_originated", nullable = false, length = 300)
        public String phaseOriginated;
        @Column(name = "phase_found", nullable = false, length = 300)
        public String phaseFound;
        @Column(name = "implementation_strategy", nullable = false, columnDefinition = "nvarchar(max)")
        public String implementationStrategy;
        @Column(name = "step_of_action_proposal", nullable = false, columnDefinition = "nvarchar(max)")
        public String stepOfActionProposal;
        @Column(name = "status", nullable = false, length = 30)
        public String status;

        protected FlowActionProposal() {
        }
    }
}
