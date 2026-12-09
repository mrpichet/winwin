ALTER TABLE confirmed_cause
    ADD root_cause_analysis_role NVARCHAR(20) NULL;

EXEC sys.sp_executesql N'
    UPDATE cc
    SET root_cause_analysis_role =
        CASE
            WHEN EXISTS (
                SELECT 1 FROM root_cause_item item
                WHERE item.flow_id = cc.flow_id
                  AND item.analysis_role = N''CURRENT''
                  AND item.id = cc.root_cause_item_id
            ) THEN N''CURRENT''
            WHEN EXISTS (
                SELECT 1 FROM root_cause_item item
                WHERE item.flow_id = cc.flow_id
                  AND item.analysis_role = N''SYSTEM''
                  AND item.id = cc.root_cause_item_id
            ) THEN N''SYSTEM''
        END
    FROM confirmed_cause cc
    WHERE cc.root_cause_item_id IS NOT NULL;
';

EXEC sys.sp_executesql N'
    IF EXISTS (
        SELECT 1 FROM confirmed_cause
        WHERE (root_cause_item_id IS NULL AND root_cause_analysis_role IS NOT NULL)
           OR (root_cause_item_id IS NOT NULL AND root_cause_analysis_role IS NULL)
    )
    BEGIN
        THROW 51000, ''A confirmed cause references a missing root-cause item.'', 1;
    END;
';

EXEC sys.sp_executesql N'
    ALTER TABLE confirmed_cause
        ADD CONSTRAINT ck_confirmed_cause_root_item_pair
        CHECK ((root_cause_item_id IS NULL AND root_cause_analysis_role IS NULL)
            OR (root_cause_item_id IS NOT NULL AND root_cause_analysis_role IS NOT NULL));
';

EXEC sys.sp_executesql N'
    ALTER TABLE confirmed_cause
        ADD CONSTRAINT fk_confirmed_cause_root_item
        FOREIGN KEY (flow_id, root_cause_analysis_role, root_cause_item_id)
        REFERENCES root_cause_item (flow_id, analysis_role, id);
';
