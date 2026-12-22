CREATE TABLE car_project (
    code NVARCHAR(100) NOT NULL CONSTRAINT pk_car_project PRIMARY KEY,
    name NVARCHAR(500) NOT NULL,
    active BIT NOT NULL CONSTRAINT df_car_project_active DEFAULT 1,
    position INT NOT NULL CONSTRAINT df_car_project_position DEFAULT 0
);

CREATE TABLE car_user (
    id NVARCHAR(100) NOT NULL CONSTRAINT pk_car_user PRIMARY KEY,
    name NVARCHAR(300) NOT NULL,
    email NVARCHAR(300) NOT NULL,
    roles NVARCHAR(300) NOT NULL,
    team NVARCHAR(200) NOT NULL,
    active BIT NOT NULL CONSTRAINT df_car_user_active DEFAULT 1,
    projects NVARCHAR(1000) NULL,
    position INT NOT NULL CONSTRAINT df_car_user_position DEFAULT 0
);

-- Migrate existing projects and users from car_settings JSON before dropping car_settings
IF OBJECT_ID(N'dbo.car_settings', N'U') IS NOT NULL
BEGIN
    INSERT INTO car_project (code, name, active, position)
    SELECT
        p.code,
        ISNULL(p.name, p.code),
        ISNULL(p.active, 1),
        ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1
    FROM car_settings s
    CROSS APPLY OPENJSON(s.payload, '$.projects')
    WITH (
        code NVARCHAR(100) '$.code',
        name NVARCHAR(500) '$.name',
        active BIT '$.active'
    ) p
    WHERE p.code IS NOT NULL AND LTRIM(RTRIM(p.code)) <> ''
      AND NOT EXISTS (SELECT 1 FROM car_project existing WHERE existing.code = p.code);

    INSERT INTO car_user (id, name, email, roles, team, active, projects, position)
    SELECT
        u.id,
        ISNULL(u.name, u.id),
        ISNULL(u.email, ''),
        ISNULL(
            (SELECT STRING_AGG(CAST(r.[value] AS NVARCHAR(100)), ',')
             FROM OPENJSON(u.roles_json) r),
            'ADMIN'
        ),
        ISNULL(u.team, ''),
        ISNULL(u.active, 1),
        (SELECT STRING_AGG(CAST(pr.[value] AS NVARCHAR(100)), ',')
         FROM OPENJSON(u.projects_json) pr),
        ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1
    FROM car_settings s
    CROSS APPLY OPENJSON(s.payload, '$.users')
    WITH (
        id NVARCHAR(100) '$.id',
        name NVARCHAR(300) '$.name',
        email NVARCHAR(300) '$.email',
        roles_json NVARCHAR(MAX) '$.roles' AS JSON,
        team NVARCHAR(200) '$.team',
        active BIT '$.active',
        projects_json NVARCHAR(MAX) '$.projects' AS JSON
    ) u
    WHERE u.id IS NOT NULL AND LTRIM(RTRIM(u.id)) <> ''
      AND NOT EXISTS (SELECT 1 FROM car_user existing WHERE existing.id = u.id);

    DROP TABLE car_settings;
END;
