CREATE TABLE car_snapshot (
    id BIGINT NOT NULL CONSTRAINT pk_car_snapshot PRIMARY KEY,
    payload NVARCHAR(MAX) NOT NULL,
    CONSTRAINT ck_car_snapshot_singleton CHECK (id = 1),
    CONSTRAINT ck_car_snapshot_payload_json CHECK (ISJSON(payload) = 1)
);
