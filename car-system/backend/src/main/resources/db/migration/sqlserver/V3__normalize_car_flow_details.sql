EXEC sp_rename N'dbo.car_flow_content', N'car_flow_content_legacy';

CREATE TABLE flow_problem (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    name NVARCHAR(500) NOT NULL,
    category NVARCHAR(500) NOT NULL,
    project_code NVARCHAR(100) NOT NULL,
    project_id NVARCHAR(100) NOT NULL,
    description NVARCHAR(MAX) NULL,
    frequency INT NOT NULL,
    weight FLOAT NOT NULL,
    CONSTRAINT pk_flow_problem PRIMARY KEY (flow_id, id),
    CONSTRAINT uq_flow_problem_position UNIQUE (flow_id, position),
    CONSTRAINT fk_flow_problem_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_problem_column (
    flow_id NVARCHAR(100) NOT NULL,
    column_name NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    CONSTRAINT pk_flow_problem_column PRIMARY KEY (flow_id, column_name),
    CONSTRAINT uq_flow_problem_column_position UNIQUE (flow_id, position),
    CONSTRAINT fk_flow_problem_column_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE problem_group (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    name NVARCHAR(500) NOT NULL,
    origin NVARCHAR(30) NOT NULL,
    CONSTRAINT pk_problem_group PRIMARY KEY (flow_id, id),
    CONSTRAINT uq_problem_group_position UNIQUE (flow_id, position),
    CONSTRAINT fk_problem_group_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE problem_group_problem (
    flow_id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    problem_id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    CONSTRAINT pk_problem_group_problem PRIMARY KEY (flow_id, group_id, problem_id),
    CONSTRAINT uq_problem_group_problem_position UNIQUE (flow_id, group_id, position),
    CONSTRAINT fk_problem_group_problem_group FOREIGN KEY (flow_id, group_id)
        REFERENCES problem_group(flow_id, id),
    CONSTRAINT fk_problem_group_problem_problem FOREIGN KEY (flow_id, problem_id)
        REFERENCES flow_problem(flow_id, id)
);

CREATE TABLE flow_selection (
    flow_id NVARCHAR(100) NOT NULL CONSTRAINT pk_flow_selection PRIMARY KEY,
    recommended_group_id NVARCHAR(100) NULL,
    follows_result BIT NOT NULL,
    reason NVARCHAR(MAX) NULL,
    CONSTRAINT fk_flow_selection_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id),
    CONSTRAINT fk_flow_selection_recommended_group FOREIGN KEY (flow_id, recommended_group_id)
        REFERENCES problem_group(flow_id, id)
);

CREATE TABLE flow_selection_group (
    flow_id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    CONSTRAINT pk_flow_selection_group PRIMARY KEY (flow_id, group_id),
    CONSTRAINT uq_flow_selection_group_position UNIQUE (flow_id, position),
    CONSTRAINT fk_flow_selection_group_selection FOREIGN KEY (flow_id) REFERENCES flow_selection(flow_id),
    CONSTRAINT fk_flow_selection_group_group FOREIGN KEY (flow_id, group_id)
        REFERENCES problem_group(flow_id, id)
);

CREATE TABLE root_cause_state (
    flow_id NVARCHAR(100) NOT NULL CONSTRAINT pk_root_cause_state PRIMARY KEY,
    generator NVARCHAR(30) NULL,
    note NVARCHAR(MAX) NULL,
    generated_at DATETIMEOFFSET NULL,
    CONSTRAINT fk_root_cause_state_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE root_cause_analysis (
    flow_id NVARCHAR(100) NOT NULL,
    analysis_role NVARCHAR(20) NOT NULL,
    method NVARCHAR(30) NOT NULL,
    CONSTRAINT pk_root_cause_analysis PRIMARY KEY (flow_id, analysis_role),
    CONSTRAINT fk_root_cause_analysis_state FOREIGN KEY (flow_id) REFERENCES root_cause_state(flow_id)
);

CREATE TABLE root_cause_item (
    flow_id NVARCHAR(100) NOT NULL,
    analysis_role NVARCHAR(20) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    source NVARCHAR(30) NOT NULL,
    category NVARCHAR(100) NULL,
    cause NVARCHAR(MAX) NULL,
    level INT NULL,
    question NVARCHAR(MAX) NULL,
    answer NVARCHAR(MAX) NULL,
    failure_mode NVARCHAR(MAX) NULL,
    effect NVARCHAR(MAX) NULL,
    severity INT NULL,
    occurrence INT NULL,
    detection INT NULL,
    CONSTRAINT pk_root_cause_item PRIMARY KEY (flow_id, analysis_role, id),
    CONSTRAINT uq_root_cause_item_position UNIQUE (flow_id, analysis_role, position),
    CONSTRAINT fk_root_cause_item_analysis FOREIGN KEY (flow_id, analysis_role)
        REFERENCES root_cause_analysis(flow_id, analysis_role)
);

CREATE TABLE confirmed_cause (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    text NVARCHAR(MAX) NOT NULL,
    kind NVARCHAR(30) NOT NULL,
    root_cause_item_id NVARCHAR(100) NULL,
    CONSTRAINT pk_confirmed_cause PRIMARY KEY (flow_id, id),
    CONSTRAINT uq_confirmed_cause_position UNIQUE (flow_id, position),
    CONSTRAINT fk_confirmed_cause_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_action (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    title NVARCHAR(500) NOT NULL,
    details NVARCHAR(MAX) NULL,
    owner_id NVARCHAR(100) NOT NULL,
    due_date DATE NOT NULL,
    CONSTRAINT pk_flow_action PRIMARY KEY (flow_id, id),
    CONSTRAINT uq_flow_action_position UNIQUE (flow_id, position),
    CONSTRAINT fk_flow_action_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE flow_action_cause (
    flow_id NVARCHAR(100) NOT NULL,
    action_id NVARCHAR(100) NOT NULL,
    cause_id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    CONSTRAINT pk_flow_action_cause PRIMARY KEY (flow_id, action_id, cause_id),
    CONSTRAINT uq_flow_action_cause_position UNIQUE (flow_id, action_id, position),
    CONSTRAINT fk_flow_action_cause_action FOREIGN KEY (flow_id, action_id)
        REFERENCES flow_action(flow_id, id),
    CONSTRAINT fk_flow_action_cause_cause FOREIGN KEY (flow_id, cause_id)
        REFERENCES confirmed_cause(flow_id, id)
);

CREATE TABLE effectiveness_result (
    flow_id NVARCHAR(100) NOT NULL CONSTRAINT pk_effectiveness_result PRIMARY KEY,
    checked_on DATE NULL,
    conclusion NVARCHAR(MAX) NULL,
    CONSTRAINT fk_effectiveness_result_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

CREATE TABLE effectiveness_measure (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    metric NVARCHAR(500) NOT NULL,
    before_value FLOAT NOT NULL,
    after_value FLOAT NOT NULL,
    lower_is_better BIT NOT NULL,
    CONSTRAINT pk_effectiveness_measure PRIMARY KEY (flow_id, id),
    CONSTRAINT uq_effectiveness_measure_position UNIQUE (flow_id, position),
    CONSTRAINT fk_effectiveness_measure_result FOREIGN KEY (flow_id)
        REFERENCES effectiveness_result(flow_id)
);

CREATE TABLE car_flow_detail_migration (
    migration_key NVARCHAR(100) NOT NULL CONSTRAINT pk_car_flow_detail_migration PRIMARY KEY,
    completed_at DATETIMEOFFSET NOT NULL,
    migrated_flows INT NOT NULL
);
