CREATE TABLE flow_fishbone (
    flow_id NVARCHAR(100) NOT NULL,
    id NVARCHAR(100) NOT NULL,
    position INT NOT NULL,
    group_id NVARCHAR(100) NOT NULL,
    category_name NVARCHAR(500) NOT NULL,
    effect_text NVARCHAR(1000) NOT NULL,
    branch_id NVARCHAR(100) NOT NULL,
    branch_side NVARCHAR(10) NOT NULL,
    branch_category NVARCHAR(30) NOT NULL,
    branch_label NVARCHAR(300) NOT NULL,
    cause_text NVARCHAR(MAX) NULL,
    highlighted BIT NOT NULL CONSTRAINT df_flow_fishbone_highlighted DEFAULT 0,
    CONSTRAINT pk_flow_fishbone PRIMARY KEY (flow_id, id),
    CONSTRAINT fk_flow_fishbone_flow FOREIGN KEY (flow_id) REFERENCES car_flow(id)
);

-- Migrate existing data from the 3 old Fishbone tables into single flow_fishbone table
IF OBJECT_ID(N'dbo.flow_fishbone_diagram', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.flow_fishbone_branch', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.flow_fishbone_cause', N'U') IS NOT NULL
BEGIN
    INSERT INTO flow_fishbone (
        flow_id, id, position, group_id, category_name, effect_text,
        branch_id, branch_side, branch_category, branch_label, cause_text, highlighted
    )
    SELECT
        d.flow_id,
        COALESCE(c.id, b.id),
        ROW_NUMBER() OVER (PARTITION BY d.flow_id ORDER BY d.position, b.position, ISNULL(c.position, 0)) - 1,
        d.group_id,
        d.category_name,
        d.effect_text,
        b.id,
        b.side,
        b.category,
        b.label,
        c.cause_text,
        ISNULL(c.highlighted, 0)
    FROM flow_fishbone_diagram d
    JOIN flow_fishbone_branch b ON b.flow_id = d.flow_id AND b.group_id = d.group_id
    LEFT JOIN flow_fishbone_cause c ON c.flow_id = b.flow_id AND c.branch_id = b.id;

    DROP TABLE flow_fishbone_cause;
    DROP TABLE flow_fishbone_branch;
    DROP TABLE flow_fishbone_diagram;
END;

-- Add group_id and problem_statement to flow_five_whys_step for per-category 5 Whys persistence
IF COL_LENGTH(N'dbo.flow_five_whys_step', N'group_id') IS NULL
BEGIN
    ALTER TABLE flow_five_whys_step ADD
        group_id NVARCHAR(100) NULL,
        problem_statement NVARCHAR(1000) NULL;
END;
