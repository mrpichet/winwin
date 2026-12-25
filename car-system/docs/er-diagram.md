# ER Diagram (domain model and SQL Server persistence)

> สถานะปัจจุบัน: Spring Data JPA/Hibernate เป็น persistence หลัก. โครงการเก็บในตาราง `car_project` (แทนที่ `car_settings` ใน V8/V9); Audit Log และ Problem Records เก็บเป็น rows; CAR Flow map กับตาราง normalized ด้านล่าง. `car_snapshot` เป็นแหล่ง import/สำรอง legacy เท่านั้น ไม่ใช่ active business store.

แผนภาพแรกแสดง logical model และความสัมพันธ์ใน domain. การอ้างอิงข้ามชุด Flow ยังคงตรวจ business rules ใน domain (`FlowValidator`, `CarRules`) ไม่ได้สร้าง foreign key ทุกจุดในฐานข้อมูล

แผนภาพถัดไปแสดง physical tables ที่ JPA ใช้:

```mermaid
erDiagram
    CAR_RECORD {
        string id PK
        int position
        string car_code
        string normalized_code UK
        long version
        json payload
    }
    CAR_PROJECT {
        string code PK
        string name
        boolean active
        int position
    }
    CAR_AUDIT_LOG {
        string id PK
        datetime occurred_at
        string actor_id
        string actor_name
        string channel
        string on_behalf_of
        string car_id
        string car_code
        string action
        string detail
    }
    PROBLEM_RECORD {
        string id PK
        int position UK
        string project_code
        int frequency
        double weight
        date occurred_on
    }
    CAR_FLOW {
        string id PK
        string code UK
        string category_type "ORGANIZATION / PROJECT / PRODUCT_SERVICE"
        string problem_type "SINGLE_PROBLEM / PROBLEM_COLLECTION"
        string process_code "WIP-SE / WIP-PM / WIP-MAS / WIP-PR / WIP-PPQA"
        string product "V11: Product name (nullable)"
        date period_from
        date period_to
        string primary_technique
        int pareto_threshold "V17: Pareto XX/XX threshold (nullable)"
        decimal histogram_bin_width "V17: Histogram bin width (nullable)"
        decimal histogram_bin_min "V17: Histogram X min (nullable)"
        decimal histogram_bin_max "V17: Histogram X max (nullable)"
        string car_topic
        string issue_id
        string approved_by "V13: Approved By (nullable)"
        date approved_date "V15: Approved Date (nullable)"
        date car_meeting_date
        int meeting_attendees
        int meeting_duration_minutes
        long version
        datetime created_at
        datetime updated_at
    }
    CAR_JPA_MIGRATION {
        string migration_key PK
        datetime completed_at
        int imported_records
    }
    CAR_SNAPSHOT {
        long id PK
        json payload "legacy import/recovery only"
    }
```

CAR Flow tables include `CAR_FLOW_PROJECT`, `FLOW_PROBLEM` (`metric_value` V12, `source_file_name` & `source_sheet_name` V16), `FLOW_PROBLEM_COLUMN`, `PROBLEM_GROUP`, `PROBLEM_GROUP_PROBLEM`, `FLOW_SELECTION`, `FLOW_SELECTION_GROUP`, `ROOT_CAUSE_STATE`, `ROOT_CAUSE_ANALYSIS`, `ROOT_CAUSE_ITEM`, `CONFIRMED_CAUSE`, `FLOW_ACTION`, `FLOW_ACTION_CAUSE`, `EFFECTIVENESS_RESULT`, `EFFECTIVENESS_MEASURE`, `FLOW_PARETO_WEIGHT`, `FLOW_HYPOTHESIS_CONFIG`, และตารางเชิงสัมพันธ์เพิ่มเติม (V7–V17): `FLOW_SELECTED_TECHNIQUE`, `FLOW_STEP4_FMEA` (`process_activity` V14), `FLOW_STEP4_PICK_CHART`, `FLOW_TEAM_MEMBER`, `FLOW_SELECTED_RC_METHOD`, `FLOW_FISHBONE`, `FLOW_FIVE_WHYS_STEP`, `FLOW_RC_SUMMARY_DETAIL`, `FLOW_STEP6_FMEA` (`process_activity` V14), `FLOW_ACTION_PROPOSAL` (`phase_found`).

```mermaid
erDiagram
    CAR_FLOW ||--o{ FLOW_SELECTED_TECHNIQUE : "Step 1 multi-select"
    CAR_FLOW ||--o{ FLOW_STEP4_FMEA : "Step 4 FMEA S/O/D/RPN"
    CAR_FLOW ||--o{ FLOW_STEP4_PICK_CHART : "Step 4 Pick 2x2"
    CAR_FLOW ||--o{ FLOW_TEAM_MEMBER : "Step 6 CAR Team"
    CAR_FLOW ||--o{ FLOW_SELECTED_RC_METHOD : "Step 6 RC methods"
    CAR_FLOW ||--o{ FLOW_FISHBONE : "Step 6 Fishbone 6M (single table)"
    CAR_FLOW ||--o{ FLOW_FIVE_WHYS_STEP : "Step 6 5 Whys (per group)"
    CAR_FLOW ||--o{ FLOW_RC_SUMMARY_DETAIL : "Step 6 Summary table"
    CAR_FLOW ||--o{ FLOW_STEP6_FMEA : "Step 6 FMEA + Recalc RPN"
    CAR_FLOW ||--o{ FLOW_ACTION_PROPOSAL : "Action Proposals (AP#XX)"
```

```mermaid
erDiagram
    SNAPSHOT ||--|| SETTINGS : settings
    SNAPSHOT ||--o{ CAR : cars
    SNAPSHOT ||--o{ AUDIT_ENTRY : auditLog
    SNAPSHOT ||--o{ CAR_FLOW : flows
    SNAPSHOT ||--o{ PROBLEM_RECORD : problemRecords

    SETTINGS ||--o{ USER : users
    SETTINGS ||--o{ PROJECT : projects
    SETTINGS ||--o{ ORGANIZATIONAL_FOCUS : organizationalFocus
    SETTINGS ||--o{ ANALYSIS_METHOD : analysisMethods

    USER }o--o{ PROJECT : "projects (v4: สมาชิกโครงการ)"
    PROBLEM_RECORD }o--|| PROJECT : projectCode

    CAR_FLOW ||--o{ FLOW_PROBLEM : problems
    CAR_FLOW ||--o{ PROBLEM_GROUP : groups
    PROBLEM_GROUP }o--o{ FLOW_PROBLEM : problemIds
    CAR_FLOW ||--o| FLOW_SELECTION : selection
    FLOW_SELECTION }o--|| PROBLEM_GROUP : groupId
    CAR_FLOW ||--o| ROOT_CAUSE_STATE : rootCause
    ROOT_CAUSE_STATE ||--o{ ROOT_CAUSE_ITEM : "system / current"
    CAR_FLOW ||--o{ CONFIRMED_CAUSE : causes
    CONFIRMED_CAUSE }o--o| ROOT_CAUSE_ITEM : rootCauseItemId
    CAR_FLOW ||--o{ FLOW_ACTION : actions
    FLOW_ACTION }o--|{ CONFIRMED_CAUSE : causeIds
    FLOW_ACTION }o--|| USER : ownerId
    CAR_FLOW ||--o| EFFECTIVENESS_RESULT : effectiveness
    EFFECTIVENESS_RESULT ||--|{ EFFECTIVENESS_MEASURE : measures
    CAR_FLOW }o--o{ PROJECT : "scope.projectCodes"
    CAR_FLOW }o--|| USER : createdBy
    AUDIT_ENTRY }o--o| CAR_FLOW : "carId = flow id"
    AUDIT_ENTRY }o--o| CAR : carId

    USER {
        string id PK
        string name
        string email
        set roles "REPORTER ANALYST PM EPG REVIEWER ADMIN"
        string team
        boolean active
        set projects "v4"
    }
    PROJECT {
        string code PK
        string name
        boolean active
    }
    PROBLEM_RECORD {
        string id PK
        string name
        string category
        string projectCode FK
        string description
        int frequency
        double weight
        date occurredOn
    }
    CAR_FLOW {
        string id PK
        string code "FLOW-yyyy-NNNN"
        string title
        string level "ORGANIZATION PROJECT"
        string scopeMode "PROJECTS DATE_RANGE"
        date scopeFrom
        date scopeTo
        string technique "PARETO HYPOTHESIS"
        double alpha "0.01 0.05 0.10"
        list columnOrder
        map weights "groupId to 1-10"
        boolean actionsConfirmed
        int completedStep "0-9"
        long version "optimistic lock"
        string createdBy FK
        datetime createdAt
        datetime updatedAt
    }
    FLOW_PROBLEM {
        string id PK
        string name
        string category
        string projectCode FK
        string description
        int frequency
        decimal weight "3 decimals"
        decimal metric_value "V12: DECIMAL(18,3) nullable"
        string source_file_name "V16: Excel workbook name"
        string source_sheet_name "V16: Excel sheet name"
    }
    PROBLEM_GROUP {
        string id PK
        string name
        list problemIds
        string origin "SYSTEM USER"
    }
    FLOW_SELECTION {
        string groupId FK
        string recommendedGroupId
        boolean followsResult
        string reason
    }
    ROOT_CAUSE_STATE {
        string generator "SYSTEM_RULE SYSTEM_LLM"
        string note
        datetime generatedAt
    }
    ROOT_CAUSE_ITEM {
        string id PK
        string method "FISHBONE FIVE_WHYS FMEA"
        string source "SYSTEM_RULE SYSTEM_LLM USER_EDITED USER_ADDED"
        string category "6M Fishbone"
        string cause
        int level "5 Whys"
        string question
        string answer
        string failureMode "FMEA"
        string effect
        int severity
        int occurrence
        int detection
    }
    CONFIRMED_CAUSE {
        string id PK
        string text
        string kind "OCCURRENCE ESCAPE"
        string rootCauseItemId FK
    }
    FLOW_ACTION {
        string id PK
        string title
        string details
        string ownerId FK
        date dueDate
        list causeIds
    }
    EFFECTIVENESS_RESULT {
        date checkedOn
        string conclusion
    }
    EFFECTIVENESS_MEASURE {
        string id PK
        string metric
        double before
        double after
        boolean lowerIsBetter
    }
    CAR {
        string id PK
        string carCode
        string status "workflow เดิม DRAFT ถึง CLOSED"
        long version
    }
    AUDIT_ENTRY {
        string id PK
        string carId
        string action
        string actorId
        string channel "UI API MCP SYSTEM"
        datetime at
    }
```

## Migration

การ migrate ไฟล์ JSON เดิมยังทำใน `SnapshotMigrator` ทีละขั้น. Flyway สร้าง SQL Server schema; startup migration อ่าน snapshot และ Flow tables เดิม แล้ว import ไปยัง JPA entities ภายใน transaction เดียว พร้อม `car_jpa_migration` marker. ถ้าพบข้อมูล JPA แต่ไม่มี marker จะหยุด startup แทนการเขียนทับข้อมูล. `car_snapshot` และ Flow tables เดิมไม่ถูกลบระหว่างการย้าย.

| จาก → ถึง | สิ่งที่เปลี่ยน |
|---|---|
| v1 → v2, v2 → v3 | (เวอร์ชันก่อนหน้า) |
| **v3 → v4** | เพิ่ม `flows: []`; สร้าง `problemRecords` จาก `problemCandidates` ของ CAR ที่มี `projectCode`; เพิ่ม `users[].projects: []` (กำหนดสมาชิกภายหลังที่หน้าตั้งค่า) |
| **Flyway V2** | เพิ่มตารางหัว CAR Flow, scope projects และ config |
| **Flyway V3** | สร้างตารางลูก/ความสัมพันธ์ตาม ER; เปลี่ยนชื่อตาราง JSON เดิมเป็น `car_flow_content_legacy`; ตอนเริ่มระบบย้ายแถว legacy แบบ atomic แล้วล้างแถวเมื่อสำเร็จ; นำเข้าจาก `car_snapshot` แบบ idempotent ด้วย marker `snapshot-v4`; ไม่ลบ snapshot |
| **Flyway V4** | เพิ่ม foreign key ของ `CONFIRMED_CAUSE.rootCauseItemId` ไปยังรายการ Root Cause (เลือก analysis role ที่ตรงกับรายการเดิม) |
| **Flyway V5** | รักษา precision ของ `FLOW_PROBLEM.weight` ด้วย `DECIMAL(38,18)` |
| **Flyway V6** | สร้าง JPA tables สำหรับ CAR, Settings, Audit Log, Problem Records และ migration marker |

ทดสอบใน `SnapshotStoreTest.migratesV3ToV4`, `migratesV1` (v1 → v4) และ `repositoryMigratesFileOnLoad`
