ALTER TABLE car_flow ADD
    category_type NVARCHAR(30) NULL,
    problem_type NVARCHAR(30) NULL,
    process_code NVARCHAR(50) NULL,
    period_from DATE NULL,
    period_to DATE NULL,
    single_problem_name NVARCHAR(500) NULL,
    single_problem_category NVARCHAR(500) NULL,
    single_problem_description NVARCHAR(MAX) NULL,
    single_problem_frequency INT NULL,
    primary_technique NVARCHAR(30) NULL,
    car_product_project_name NVARCHAR(500) NULL,
    car_topic NVARCHAR(1000) NULL,
    issue_id NVARCHAR(100) NULL,
    car_meeting_date DATE NULL,
    meeting_attendees INT NULL,
    meeting_duration_minutes INT NULL,
    five_whys_problem_statement NVARCHAR(MAX) NULL;

CREATE TABLE flow_selected_technique (
    flow_id NVARCHAR(100) NOT NULL,
    technique NVARCHAR(30) NOT NULL,
    position INT NOT NULL,
    CONSTRAINT pk_flow_selected_technique PRIMARY KEY (flow_id, technique),
    CONSTRAINT fk_flow_selected_technique_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_step4_fmea (
    flow_id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    severity INT NULL,
    occurrence INT NULL,
    detection INT NULL,
    rpn INT NULL,
    CONSTRAINT pk_flow_step4_fmea PRIMARY KEY (flow_id, group_id),
    CONSTRAINT fk_flow_step4_fmea_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_step4_pick_chart (
    flow_id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    quadrant NVARCHAR(30) NOT NULL,
    CONSTRAINT pk_flow_step4_pick_chart PRIMARY KEY (flow_id, group_id),
    CONSTRAINT fk_flow_step4_pick_chart_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_team_member (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    member_name NVARCHAR(300) NOT NULL,
    member_role NVARCHAR(300) NOT NULL,
    CONSTRAINT pk_flow_team_member PRIMARY KEY (flow_id, id),
    CONSTRAINT fk_flow_team_member_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_selected_rc_method (
    flow_id NVARCHAR(100) NOT NULL,
    method NVARCHAR(30) NOT NULL,
    position INT NOT NULL,
    generator NVARCHAR(30) NULL,
    note NVARCHAR(MAX) NULL,
    generated_at NVARCHAR(60) NULL,
    CONSTRAINT pk_flow_selected_rc_method PRIMARY KEY (flow_id, method),
    CONSTRAINT fk_flow_selected_rc_method_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_fishbone_diagram (
    flow_id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    category_name NVARCHAR(500) NOT NULL,
    effect_text NVARCHAR(1000) NOT NULL,
    CONSTRAINT pk_flow_fishbone_diagram PRIMARY KEY (flow_id, group_id),
    CONSTRAINT fk_flow_fishbone_diagram_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_fishbone_branch (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    side NVARCHAR(10) NOT NULL,
    category NVARCHAR(30) NOT NULL,
    label NVARCHAR(300) NOT NULL,
    CONSTRAINT pk_flow_fishbone_branch PRIMARY KEY (flow_id, id),
    CONSTRAINT fk_flow_fishbone_branch_diagram FOREIGN KEY (flow_id, group_id)
        REFERENCES flow_fishbone_diagram(flow_id, group_id)
);

CREATE TABLE flow_fishbone_cause (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    branch_id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    cause_text NVARCHAR(MAX) NOT NULL,
    highlighted BIT NOT NULL,
    CONSTRAINT pk_flow_fishbone_cause PRIMARY KEY (flow_id, id),
    CONSTRAINT fk_flow_fishbone_cause_branch FOREIGN KEY (flow_id, branch_id)
        REFERENCES flow_fishbone_branch(flow_id, id)
);

CREATE TABLE flow_five_whys_step (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    question NVARCHAR(500) NOT NULL,
    answer NVARCHAR(MAX) NOT NULL,
    CONSTRAINT pk_flow_five_whys_step PRIMARY KEY (flow_id, id),
    CONSTRAINT fk_flow_five_whys_step_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_rc_summary_detail (
    flow_id NVARCHAR(100) NOT NULL,
    method_type NVARCHAR(20) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    topic NVARCHAR(500) NOT NULL,
    category NVARCHAR(300) NOT NULL,
    root_cause NVARCHAR(MAX) NOT NULL,
    solution NVARCHAR(MAX) NOT NULL,
    action_level NVARCHAR(50) NOT NULL,
    action_proposals NVARCHAR(500) NULL,
    action_status NVARCHAR(30) NOT NULL,
    action_date NVARCHAR(30) NULL,
    owner_name NVARCHAR(300) NULL,
    CONSTRAINT pk_flow_rc_summary_detail PRIMARY KEY (flow_id, method_type, id),
    CONSTRAINT fk_flow_rc_summary_detail_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_step6_fmea (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    group_id NVARCHAR(100) NULL,
    process_step NVARCHAR(500) NOT NULL,
    failure_mode NVARCHAR(MAX) NOT NULL,
    effect NVARCHAR(MAX) NOT NULL,
    severity INT NOT NULL,
    cause NVARCHAR(MAX) NOT NULL,
    occurrence INT NOT NULL,
    detection INT NOT NULL,
    rpn INT NOT NULL,
    action_proposals NVARCHAR(500) NULL,
    recalc_severity INT NULL,
    recalc_occurrence INT NULL,
    recalc_detection INT NULL,
    recalc_rpn INT NULL,
    CONSTRAINT pk_flow_step6_fmea PRIMARY KEY (flow_id, id),
    CONSTRAINT fk_flow_step6_fmea_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_action_proposal (
    flow_id NVARCHAR(100) NOT NULL,
    ap_id NVARCHAR(50) NOT NULL,
    action_proposal_name NVARCHAR(500) NOT NULL,
    originator NVARCHAR(300) NOT NULL,
    problem NVARCHAR(MAX) NOT NULL,
    problem_description NVARCHAR(MAX) NOT NULL,
    root_cause NVARCHAR(MAX) NOT NULL,
    root_cause_category NVARCHAR(300) NOT NULL,
    phase_originated NVARCHAR(300) NOT NULL,
    phase_found NVARCHAR(300) NOT NULL,
    implementation_strategy NVARCHAR(MAX) NOT NULL,
    step_of_action_proposal NVARCHAR(MAX) NOT NULL,
    status NVARCHAR(30) NOT NULL,
    CONSTRAINT pk_flow_action_proposal PRIMARY KEY (flow_id, ap_id),
    CONSTRAINT fk_flow_action_proposal_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);
