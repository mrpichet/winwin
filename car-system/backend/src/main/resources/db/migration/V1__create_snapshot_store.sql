CREATE TABLE car_snapshot (
    id BIGINT PRIMARY KEY,
    payload JSONB NOT NULL,
    CONSTRAINT car_snapshot_singleton CHECK (id = 1)
);
