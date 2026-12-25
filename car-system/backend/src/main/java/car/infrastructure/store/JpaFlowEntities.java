package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Objects;

public final class JpaFlowEntities {
    private JpaFlowEntities() {
    }

    @Embeddable
    public static class FlowKey implements Serializable {
        @Column(name = "flow_id", nullable = false, length = 100)
        public String flowId;
        @Column(name = "id", nullable = false, length = 100)
        public String key;

        public FlowKey() {
        }

        public FlowKey(String flowId, String key) {
            this.flowId = flowId;
            this.key = key;
        }

        @Override
        public boolean equals(Object other) {
            return this == other || other instanceof FlowKey that
                    && Objects.equals(flowId, that.flowId) && Objects.equals(key, that.key);
        }

        @Override
        public int hashCode() {
            return Objects.hash(flowId, key);
        }
    }

    @Embeddable
    public static class FlowPair implements Serializable {
        @Column(name = "flow_id", nullable = false, length = 100)
        public String flowId;
        @Column(name = "key_one", nullable = false, length = 100)
        public String keyOne;
        @Column(name = "key_two", nullable = false, length = 100)
        public String keyTwo;

        public FlowPair() {
        }

        public FlowPair(String flowId, String keyOne, String keyTwo) {
            this.flowId = flowId;
            this.keyOne = keyOne;
            this.keyTwo = keyTwo;
        }

        @Override
        public boolean equals(Object other) {
            return this == other || other instanceof FlowPair that
                    && Objects.equals(flowId, that.flowId)
                    && Objects.equals(keyOne, that.keyOne)
                    && Objects.equals(keyTwo, that.keyTwo);
        }

        @Override
        public int hashCode() {
            return Objects.hash(flowId, keyOne, keyTwo);
        }
    }

    @Entity(name = "JpaFlowHead")
    @Table(name = "car_flow")
    public static class FlowHead {
        @Id
        @Column(name = "id", length = 100)
        public String id;
        @Column(name = "code", nullable = false, length = 50)
        public String code;
        @Column(name = "title", nullable = false, length = 200)
        public String title;
        @Column(name = "level", nullable = false, length = 30)
        public String level;
        @Column(name = "scope_mode", nullable = false, length = 30)
        public String scopeMode;
        @Column(name = "scope_from")
        public LocalDate scopeFrom;
        @Column(name = "scope_to")
        public LocalDate scopeTo;
        @Column(name = "technique", nullable = false, length = 30)
        public String technique;
        @Column(name = "actions_confirmed", nullable = false)
        public boolean actionsConfirmed;
        @Column(name = "completed_step", nullable = false)
        public int completedStep;
        @Column(name = "version", nullable = false)
        public long version;
        @Column(name = "created_by", nullable = false, length = 100)
        public String createdBy;
        @Column(name = "created_at", nullable = false)
        public OffsetDateTime createdAt;
        @Column(name = "updated_at", nullable = false)
        public OffsetDateTime updatedAt;
        @Column(name = "category_type", length = 30)
        public String categoryType;
        @Column(name = "problem_type", length = 30)
        public String problemType;
        @Column(name = "process_code", length = 50)
        public String processCode;
        @Column(name = "product", length = 100)
        public String product;
        @Column(name = "period_from")
        public LocalDate periodFrom;
        @Column(name = "period_to")
        public LocalDate periodTo;
        @Column(name = "single_problem_name", length = 500)
        public String singleProblemName;
        @Column(name = "single_problem_category", length = 500)
        public String singleProblemCategory;
        @Column(name = "single_problem_description", columnDefinition = "nvarchar(max)")
        public String singleProblemDescription;
        @Column(name = "single_problem_frequency")
        public Integer singleProblemFrequency;
        @Column(name = "primary_technique", length = 30)
        public String primaryTechnique;
        @Column(name = "pareto_threshold")
        public Integer paretoThreshold;
        @Column(name = "histogram_bin_width", precision = 18, scale = 3)
        public BigDecimal histogramBinWidth;
        @Column(name = "histogram_bin_min", precision = 18, scale = 3)
        public BigDecimal histogramBinMin;
        @Column(name = "histogram_bin_max", precision = 18, scale = 3)
        public BigDecimal histogramBinMax;
        @Column(name = "car_product_project_name", length = 500)
        public String carProductProjectName;
        @Column(name = "car_topic", length = 1000)
        public String carTopic;
        @Column(name = "issue_id", length = 100)
        public String issueId;
        @Column(name = "approved_by", length = 150)
        public String approvedBy;
        @Column(name = "approved_date")
        public LocalDate approvedDate;
        @Column(name = "car_meeting_date")
        public LocalDate carMeetingDate;
        @Column(name = "meeting_attendees")
        public Integer meetingAttendees;
        @Column(name = "meeting_duration_minutes")
        public Integer meetingDurationMinutes;
        @Column(name = "five_whys_problem_statement", columnDefinition = "nvarchar(max)")
        public String fiveWhysProblemStatement;

        protected FlowHead() {
        }
    }

    @Entity(name = "JpaFlowProject")
    @Table(name = "car_flow_project")
    public static class FlowProject {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "key", column = @Column(name = "project_code"))
        })
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;

        protected FlowProject() {
        }

        public FlowProject(String flowId, String projectCode, int position) {
            this.id = new FlowKey(flowId, projectCode);
            this.position = position;
        }
    }

    @Entity(name = "JpaFlowProblem")
    @Table(name = "flow_problem")
    public static class FlowProblem {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "name", nullable = false, length = 500)
        public String name;
        @Column(name = "category", nullable = false, length = 500)
        public String category;
        @Column(name = "project_code", nullable = false, length = 100)
        public String projectCode;
        @Column(name = "project_id", nullable = false, length = 100)
        public String projectId;
        @Column(name = "description", columnDefinition = "nvarchar(max)")
        public String description;
        @Column(name = "frequency", nullable = false)
        public int frequency;
        @Column(name = "weight", nullable = false, precision = 38, scale = 18)
        public BigDecimal weight;
        @Column(name = "metric_value", precision = 18, scale = 3)
        public BigDecimal metricValue;
        @Column(name = "source_file_name", length = 255)
        public String sourceFileName;
        @Column(name = "source_sheet_name", length = 150)
        public String sourceSheetName;

        protected FlowProblem() {
        }
    }

    @Entity(name = "JpaFlowProblemColumn")
    @Table(name = "flow_problem_column")
    public static class FlowProblemColumn {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "key", column = @Column(name = "column_name"))
        })
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;

        protected FlowProblemColumn() {
        }

        public FlowProblemColumn(String flowId, String columnName, int position) {
            this.id = new FlowKey(flowId, columnName);
            this.position = position;
        }
    }

    @Entity(name = "JpaProblemGroup")
    @Table(name = "problem_group")
    public static class ProblemGroup {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "name", nullable = false, length = 500)
        public String name;
        @Column(name = "origin", nullable = false, length = 30)
        public String origin;

        protected ProblemGroup() {
        }
    }

    @Entity(name = "JpaProblemGroupProblem")
    @Table(name = "problem_group_problem")
    public static class ProblemGroupProblem {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "keyOne", column = @Column(name = "group_id")),
                @jakarta.persistence.AttributeOverride(name = "keyTwo", column = @Column(name = "problem_id"))
        })
        public FlowPair id;
        @Column(name = "position", nullable = false)
        public int position;

        protected ProblemGroupProblem() {
        }

        public ProblemGroupProblem(String flowId, String groupId, String problemId, int position) {
            id = new FlowPair(flowId, groupId, problemId);
            this.position = position;
        }
    }

    @Entity(name = "JpaFlowSelection")
    @Table(name = "flow_selection")
    public static class FlowSelection {
        @Id
        @Column(name = "flow_id", length = 100)
        public String flowId;
        @Column(name = "recommended_group_id", length = 100)
        public String recommendedGroupId;
        @Column(name = "follows_result", nullable = false)
        public boolean followsResult;
        @Column(name = "reason", columnDefinition = "nvarchar(max)")
        public String reason;

        protected FlowSelection() {
        }
    }

    @Entity(name = "JpaFlowSelectionGroup")
    @Table(name = "flow_selection_group")
    public static class FlowSelectionGroup {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "key", column = @Column(name = "group_id"))
        })
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;

        protected FlowSelectionGroup() {
        }

        public FlowSelectionGroup(String flowId, String groupId, int position) {
            id = new FlowKey(flowId, groupId);
            this.position = position;
        }
    }

    @Entity(name = "JpaRootCauseState")
    @Table(name = "root_cause_state")
    public static class RootCauseState {
        @Id
        @Column(name = "flow_id", length = 100)
        public String flowId;
        @Column(name = "generator", length = 30)
        public String generator;
        @Column(name = "note", columnDefinition = "nvarchar(max)")
        public String note;
        @Column(name = "generated_at")
        public OffsetDateTime generatedAt;

        protected RootCauseState() {
        }
    }

    @Entity(name = "JpaRootCauseAnalysis")
    @Table(name = "root_cause_analysis")
    public static class RootCauseAnalysis {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "key", column = @Column(name = "analysis_role"))
        })
        public FlowKey id;
        @Column(name = "method", nullable = false, length = 30)
        public String method;

        protected RootCauseAnalysis() {
        }
    }

    @Entity(name = "JpaRootCauseItem")
    @Table(name = "root_cause_item")
    public static class RootCauseItem {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "keyOne", column = @Column(name = "analysis_role")),
                @jakarta.persistence.AttributeOverride(name = "keyTwo", column = @Column(name = "id"))
        })
        public FlowPair id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "source", nullable = false, length = 30)
        public String source;
        @Column(name = "category", length = 100)
        public String category;
        @Column(name = "cause", columnDefinition = "nvarchar(max)")
        public String cause;
        @Column(name = "level")
        public Integer level;
        @Column(name = "question", columnDefinition = "nvarchar(max)")
        public String question;
        @Column(name = "answer", columnDefinition = "nvarchar(max)")
        public String answer;
        @Column(name = "failure_mode", columnDefinition = "nvarchar(max)")
        public String failureMode;
        @Column(name = "effect", columnDefinition = "nvarchar(max)")
        public String effect;
        @Column(name = "severity")
        public Integer severity;
        @Column(name = "occurrence")
        public Integer occurrence;
        @Column(name = "detection")
        public Integer detection;

        protected RootCauseItem() {
        }

        public RootCauseItem(String flowId, String role, String id, int position, String source, String category,
                             String cause, Integer level, String question, String answer, String failureMode,
                             String effect, Integer severity, Integer occurrence, Integer detection) {
            this.id = new FlowPair(flowId, role, id);
            this.position = position;
            this.source = source;
            this.category = category;
            this.cause = cause;
            this.level = level;
            this.question = question;
            this.answer = answer;
            this.failureMode = failureMode;
            this.effect = effect;
            this.severity = severity;
            this.occurrence = occurrence;
            this.detection = detection;
        }
    }

    @Entity(name = "JpaConfirmedCause")
    @Table(name = "confirmed_cause")
    public static class ConfirmedCause {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "text", nullable = false, columnDefinition = "nvarchar(max)")
        public String text;
        @Column(name = "kind", nullable = false, length = 30)
        public String kind;
        @Column(name = "root_cause_item_id", length = 100)
        public String rootCauseItemId;
        @Column(name = "root_cause_analysis_role", length = 20)
        public String rootCauseAnalysisRole;

        protected ConfirmedCause() {
        }
    }

    @Entity(name = "JpaFlowAction")
    @Table(name = "flow_action")
    public static class FlowAction {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "title", nullable = false, length = 500)
        public String title;
        @Column(name = "details", columnDefinition = "nvarchar(max)")
        public String details;
        @Column(name = "owner_id", nullable = false, length = 100)
        public String ownerId;
        @Column(name = "due_date", nullable = false)
        public LocalDate dueDate;

        protected FlowAction() {
        }
    }

    @Entity(name = "JpaFlowActionCause")
    @Table(name = "flow_action_cause")
    public static class FlowActionCause {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "keyOne", column = @Column(name = "action_id")),
                @jakarta.persistence.AttributeOverride(name = "keyTwo", column = @Column(name = "cause_id"))
        })
        public FlowPair id;
        @Column(name = "position", nullable = false)
        public int position;

        protected FlowActionCause() {
        }

        public FlowActionCause(String flowId, String actionId, String causeId, int position) {
            id = new FlowPair(flowId, actionId, causeId);
            this.position = position;
        }
    }

    @Entity(name = "JpaEffectivenessResult")
    @Table(name = "effectiveness_result")
    public static class EffectivenessResult {
        @Id
        @Column(name = "flow_id", length = 100)
        public String flowId;
        @Column(name = "checked_on")
        public LocalDate checkedOn;
        @Column(name = "conclusion", columnDefinition = "nvarchar(max)")
        public String conclusion;

        protected EffectivenessResult() {
        }
    }

    @Entity(name = "JpaEffectivenessMeasure")
    @Table(name = "effectiveness_measure")
    public static class EffectivenessMeasure {
        @EmbeddedId
        public FlowKey id;
        @Column(name = "position", nullable = false)
        public int position;
        @Column(name = "metric", nullable = false, length = 500)
        public String metric;
        @Column(name = "before_value", nullable = false)
        public double beforeValue;
        @Column(name = "after_value", nullable = false)
        public double afterValue;
        @Column(name = "lower_is_better", nullable = false)
        public boolean lowerIsBetter;

        protected EffectivenessMeasure() {
        }
    }

    @Entity(name = "JpaFlowParetoWeight")
    @Table(name = "flow_pareto_weight")
    public static class FlowParetoWeight {
        @EmbeddedId
        @jakarta.persistence.AttributeOverrides({
                @jakarta.persistence.AttributeOverride(name = "flowId", column = @Column(name = "flow_id")),
                @jakarta.persistence.AttributeOverride(name = "key", column = @Column(name = "group_id"))
        })
        public FlowKey id;
        @Column(name = "weight", nullable = false)
        public double weight;

        protected FlowParetoWeight() {
        }

        public FlowParetoWeight(String flowId, String groupId, double weight) {
            id = new FlowKey(flowId, groupId);
            this.weight = weight;
        }
    }

    @Entity(name = "JpaFlowHypothesisConfig")
    @Table(name = "flow_hypothesis_config")
    public static class FlowHypothesisConfig {
        @Id
        @Column(name = "flow_id", length = 100)
        public String flowId;
        @Column(name = "alpha", nullable = false)
        public double alpha;

        protected FlowHypothesisConfig() {
        }
    }
}
