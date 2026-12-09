CREATE TABLE car_flow (
    id NVARCHAR(100) NOT NULL CONSTRAINT pk_car_flow PRIMARY KEY,
    code NVARCHAR(50) NOT NULL CONSTRAINT uq_car_flow_code UNIQUE,
    title NVARCHAR(200) NOT NULL,
    level NVARCHAR(30) NOT NULL,
    scope_mode NVARCHAR(30) NOT NULL,
    scope_from DATE NULL,
    scope_to DATE NULL,
    technique NVARCHAR(30) NOT NULL,
    actions_confirmed BIT NOT NULL,
    completed_step INT NOT NULL,
    version BIGINT NOT NULL,
    created_by NVARCHAR(100) NOT NULL,
    created_at DATETIMEOFFSET NOT NULL,
    updated_at DATETIMEOFFSET NOT NULL
);

CREATE TABLE car_flow_project (
    flow_id NVARCHAR(100) NOT NULL,
    project_code NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    CONSTRAINT pk_car_flow_project PRIMARY KEY (flow_id, project_code),
    CONSTRAINT fk_car_flow_project_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id) ON DELETE CASCADE
);

CREATE TABLE car_flow_content (
    flow_id NVARCHAR(100) NOT NULL CONSTRAINT pk_car_flow_content PRIMARY KEY,
    content NVARCHAR(MAX) NOT NULL,
    CONSTRAINT fk_car_flow_content_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id) ON DELETE CASCADE,
    CONSTRAINT ck_car_flow_content_json CHECK (ISJSON(content) = 1)
);

CREATE TABLE flow_pareto_weight (
    flow_id NVARCHAR(100) NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    weight FLOAT NOT NULL,
    CONSTRAINT pk_flow_pareto_weight PRIMARY KEY (flow_id, group_id),
    CONSTRAINT fk_flow_pareto_weight_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id) ON DELETE CASCADE
);

CREATE TABLE flow_hypothesis_config (
    flow_id NVARCHAR(100) NOT NULL CONSTRAINT pk_flow_hypothesis_config PRIMARY KEY,
    alpha FLOAT NOT NULL,
    CONSTRAINT fk_flow_hypothesis_config_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id) ON DELETE CASCADE
);

CREATE TABLE car_flow_data_migration (
    migration_key NVARCHAR(100) NOT NULL CONSTRAINT pk_car_flow_data_migration PRIMARY KEY,
    completed_at DATETIMEOFFSET NOT NULL,
    imported_flows INT NOT NULL
);
