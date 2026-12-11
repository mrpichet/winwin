# ER Diagram (domain model and SQL Server persistence)

> สถานะปัจจุบัน: Spring Data JPA/Hibernate เป็น persistence หลัก. CAR และ Settings เก็บเป็น JSON payload ต่อ aggregate ใน `car_record` และ `car_settings`; Audit Log และ Problem Records เก็บเป็น rows; CAR Flow map กับตาราง normalized ด้านล่าง. `car_snapshot` เป็นแหล่ง import/สำรอง legacy เท่านั้น ไม่ใช่ active business store.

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
    CAR_SETTINGS {
        int id PK
        long version
        json payload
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

CAR Flow tables include `CAR_FLOW_PROJECT`, `FLOW_PROBLEM`, `FLOW_PROBLEM_COLUMN`, `PROBLEM_GROUP`, `PROBLEM_GROUP_PROBLEM`, `FLOW_SELECTION`, `FLOW_SELECTION_GROUP`, `ROOT_CAUSE_STATE`, `ROOT_CAUSE_ANALYSIS`, `ROOT_CAUSE_ITEM`, `CONFIRMED_CAUSE`, `FLOW_ACTION`, `FLOW_ACTION_CAUSE`, `EFFECTIVENESS_RESULT`, `EFFECTIVENESS_MEASURE`, `FLOW_PARETO_WEIGHT`, and `FLOW_HYPOTHESIS_CONFIG`.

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
