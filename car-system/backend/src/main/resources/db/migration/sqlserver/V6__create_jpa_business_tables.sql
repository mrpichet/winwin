CREATE TABLE car_record (
    id NVARCHAR(100) NOT NULL CONSTRAINT pk_car_record PRIMARY KEY,
    position INT NOT NULL,
    car_code NVARCHAR(100) NOT NULL,
    normalized_code NVARCHAR(100) NOT NULL,
    version BIGINT NOT NULL,
    payload NVARCHAR(MAX) NOT NULL,
    CONSTRAINT uq_car_record_normalized_code UNIQUE (normalized_code),
    CONSTRAINT ck_car_record_payload_json CHECK (ISJSON(payload) = 1)
);

CREATE TABLE car_settings (
    id INT NOT NULL CONSTRAINT pk_car_settings PRIMARY KEY,
    version BIGINT NOT NULL,
    payload NVARCHAR(MAX) NOT NULL,
    CONSTRAINT ck_car_settings_singleton CHECK (id = 1),
    CONSTRAINT ck_car_settings_payload_json CHECK (ISJSON(payload) = 1)
);

CREATE TABLE car_audit_log (
    id NVARCHAR(100) NOT NULL CONSTRAINT pk_car_audit_log PRIMARY KEY,
    occurred_at DATETIMEOFFSET NOT NULL,
    actor_id NVARCHAR(100) NOT NULL,
    actor_name NVARCHAR(200) NOT NULL,
    channel NVARCHAR(30) NOT NULL,
    on_behalf_of NVARCHAR(100) NULL,
    car_id NVARCHAR(100) NULL,
    car_code NVARCHAR(100) NULL,
    action NVARCHAR(100) NOT NULL,
    detail NVARCHAR(MAX) NULL
);

CREATE INDEX ix_car_audit_log_car_time ON car_audit_log (car_id, occurred_at);
CREATE INDEX ix_car_audit_log_time ON car_audit_log (occurred_at DESC);

CREATE TABLE problem_record (
    id NVARCHAR(100) NOT NULL CONSTRAINT pk_problem_record PRIMARY KEY,
    position INT NOT NULL,
    name NVARCHAR(500) NOT NULL,
    category NVARCHAR(500) NULL,
    project_code NVARCHAR(100) NOT NULL,
    description NVARCHAR(MAX) NULL,
    frequency INT NOT NULL,
    weight FLOAT NOT NULL,
    occurred_on DATE NULL,
    CONSTRAINT uq_problem_record_position UNIQUE (position)
);

CREATE TABLE car_jpa_migration (
    migration_key NVARCHAR(100) NOT NULL CONSTRAINT pk_car_jpa_migration PRIMARY KEY,
    completed_at DATETIMEOFFSET NOT NULL,
    imported_records INT NOT NULL
);
