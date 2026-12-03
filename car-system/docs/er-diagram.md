# ER Diagram (snapshot schema v4)

ระบบไม่มีฐานข้อมูลเชิงสัมพันธ์ ข้อมูลทั้งหมดอยู่ในหน่วยความจำและบันทึกเป็นไฟล์ JSON ไฟล์เดียว (`Snapshot`) แผนภาพนี้แสดงเอนทิตีและความสัมพันธ์ตามโครงสร้างของไฟล์นั้น ลูกศร "อ้างถึง" คือการเก็บรหัส (`id`/`code`) ไม่ใช่ foreign key ของฐานข้อมูล ความถูกต้องของการอ้างถึงตรวจใน domain (`FlowValidator`, `CarRules`)

ส่วนที่เพิ่มใน v4 (CAR Flow): `CAR_FLOW` และเอนทิตีลูก, `PROBLEM_RECORD`, และ `USER.projects`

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
        double weight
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

## Migration (schemaVersion)

ไม่มี Flyway เพราะไม่มีฐานข้อมูล การ migrate ทำตอนอ่านไฟล์ใน `SnapshotMigrator` ทีละขั้นและสำรองไฟล์เดิม (`backups/…-migrate-vN.json`) ก่อนเขียนทับ

| จาก → ถึง | สิ่งที่เปลี่ยน |
|---|---|
| v1 → v2, v2 → v3 | (เวอร์ชันก่อนหน้า) |
| **v3 → v4** | เพิ่ม `flows: []`; สร้าง `problemRecords` จาก `problemCandidates` ของ CAR ที่มี `projectCode`; เพิ่ม `users[].projects: []` (กำหนดสมาชิกภายหลังที่หน้าตั้งค่า) |

ทดสอบใน `SnapshotStoreTest.migratesV3ToV4`, `migratesV1` (v1 → v4) และ `repositoryMigratesFileOnLoad`
