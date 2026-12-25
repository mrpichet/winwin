# สถาปัตยกรรมระบบ CAR

## ภาพรวม

Backend เป็น **Maven project เดียว** (`backend/pom.xml`, artifact `car-system`) แบ่งชั้นด้วย package ใต้ `car` และใช้ `ArchitectureTest` บังคับทิศทางการพึ่งพา

```mermaid
flowchart LR
    UI["car-ui (React + Vite)<br/>ตรวจข้อมูลเบื้องต้น แสดง blockers/errors จาก API"]
    subgraph JAR["car-system.jar (Spring Boot 4.1.2, Java 25)"]
        API["car.api<br/>Controller · DTO + Jakarta Validation<br/>ProblemDetail · Security · SPA"]
        APP["car.application<br/>CarWorkflowService · CarFlowService<br/>Query/Report/Settings services · ports"]
        DOM["car.domain (Java ล้วน)<br/>model · rules · calc<br/>flow (CarFlow, ChiSquareTest, FlowValidator, rootcause)"]
        INF["car.infrastructure<br/>Spring Data JPA + Hibernate<br/>JDBC only for legacy snapshot import · seed · stats · llm"]
    end
    UI -- "same-origin /api/v1 + CSRF" --> API
    API --> APP --> DOM
    INF -. implements ports .-> APP
    INF --> DOM
```

กฎการพึ่งพา (ตรวจโดย `ArchitectureTest` ซึ่งสแกน import ของทุกไฟล์):

| ชั้น (package) | ห้าม import |
|---|---|
| `car.domain` | Spring, Jackson, `jakarta.*`, `car.application`, `car.infrastructure`, `car.api` |
| `car.application` | Spring, `car.infrastructure`, `car.api` |
| `car.infrastructure` | `car.api` |

`car.domain` ไม่มี dependency ภายนอก (mapping JSON ทำด้วย mix-in ใน infrastructure) chi-square จึงเขียนด้วย Java ล้วน และทดสอบเทียบกับ Apache Commons Math ที่ใช้อยู่แล้วใน infrastructure

## โครงสร้างเดิม และเหตุที่เปลี่ยน

เวอร์ชัน 1 เป็น Maven multi-module: `car-domain`, `car-application`, `car-infrastructure`, `car-api` แต่ละโมดูลมี `pom.xml` และ `src/main/java` ของตัวเอง เพราะใน Maven หนึ่งโมดูลคือหนึ่ง artifact ที่ build แยกกัน จึงต้องมีไฟล์ build และโฟลเดอร์ source ของตัวเอง ข้อดีคือ compiler กันการ import ข้ามชั้นได้ ข้อเสียคือต้องดูแล pom 5 ไฟล์ (รวม parent) และโฟลเดอร์ซ้ำ ๆ ในขณะที่ระบบ deploy เป็น JAR เดียวและไม่มีใครใช้โมดูลแยก package ยังเป็น `com.example.car.*` ซึ่ง `com.example` ไม่มีความหมาย

เวอร์ชัน 2 รวมเป็นโปรเจกต์เดียว (ย้ายไฟล์ด้วย `git mv` เพื่อเก็บประวัติ), เปลี่ยน package เป็น `car.domain|application|infrastructure|api` และย้ายการกันข้ามชั้นไปไว้ใน `ArchitectureTest` แทน (ตรวจ `grep -r "com.example"` แล้วไม่พบ)

## Package

| Package | หน้าที่ |
|---|---|
| `car.domain.model`, `.rules`, `.calc` | CAR workflow เดิม: entity/record/enum, `CarRules`, `CarStateMachine`, Pareto/FMEA/ODC/Cost |
| `car.domain.flow` | CAR Flow: `CarFlow` (record + Builder), `FlowScope`, `FlowValidator`, `FlowAccessPolicy`, `ProblemGrouper`, `FlowAnalyzer`, `ChiSquareTest` |
| `car.domain.flow.rootcause` | sealed `RootCauseAnalysis` / `RootCauseItem` (Fishbone/5 Whys/FMEA), `RootCauseGenerator`, `RuleBasedRootCauseGenerator`, `RootCauseSchema`, `RootCauseMerger` |
| `car.application.service`, `.query`, `.command`, `.support`, `.port` | use case ของ CAR เดิม, ports (`CarRepository`, `FlowRepository`, `ProblemRecordRepository`, ...) |
| `car.application.flow` | `CarFlowService` (จุดแก้ไขเดียวของ CAR Flow), `FlowCommands`, `FlowViews`, `FallbackRootCauseGenerator` |
| `car.infrastructure.store` | Spring Data JPA repositories/entities, one-time JDBC snapshot/Flow importer, legacy `SnapshotFile` backup |
| `car.infrastructure.llm` | `LlmRootCauseGenerator`, `LlmTransport`, `JdkHttpLlmTransport` |
| `car.infrastructure.seed`, `.stats` | ข้อมูลตัวอย่าง (`SeedData`, `FlowSeed`), `CommonsMathStatisticsService` |
| `car.api.*` | `controller` (รวม `FlowController`), `dto` (รวม `FlowDtos`), `config` (`CoreConfig`, `FlowConfig`), `security`, `web` |

## ลำดับการแก้ไขข้อมูล (CAR เดิม เช่น เปลี่ยนสถานะ)

CAR Flow ใช้ลำดับเดียวกัน (ผู้กระทำ → สิทธิ์ → version → ขั้นที่ไปถึงได้ → ตรวจข้อมูล → บันทึก → audit) ดู sequence diagram ใน [car-flow.md](car-flow.md)

1. Controller รับ `TransitionBody` (Bean Validation: ต้องมี `version`, `target`)
2. `CarWorkflowService.transition()` → `MutationSupport.mutate()`
   1. ต้องมีผู้กระทำจาก `CurrentUserService` (ไม่มีได้ 422 "กรุณาเลือกผู้ใช้...")
   2. โหลดสำเนา CAR และตรวจ `version` (ไม่ตรงได้ 409)
   3. เรียก `CarRules.canTransition(car, request, ctx)` — ถ้ามี blockers ได้ 422 พร้อมข้อความไทย
   4. ทำ side effect (เช่น เปิดรอบใหม่, บันทึก previousStatus, ปิดรอบ)
   5. `repo.update(car, expectedVersion)` ใช้ version compare-and-set ผ่าน Spring Data JPA/Hibernate
   6. เขียน `AuditEntry` (actor, channel UI/API/MCP/SYSTEM, onBehalfOf)
3. Controller ตอบ `CarDetailResponse` ที่คำนวณ transitions ใหม่

## การเก็บข้อมูล

- Spring Data JPA และ Hibernate เป็น persistence หลักบน **SQL Server**; Flyway จัดการ schema migration ตั้งแต่ `V1`–`V17` และ Hibernate ใช้ `ddl-auto=validate` เพื่อยืนยัน mapping
- รายชื่อโครงการเก็บที่ตาราง `car_project` (แทนที่ตาราง `car_settings` และลบ `car_user` ออกแล้วใน `V8`–`V9`); Audit Log และ Problem Records เก็บเป็น entity rows
- CAR Flow และ Workspace (Step 1 / 4 / 6 และ Action Proposal `AP#XX`) ใช้ตาราง relational เต็มรูปแบบ (`V7`–`V17`): `car_flow` (`product` V11, `approved_by` V13, `approved_date` V15, `pareto_threshold` & `histogram_bin_width/min/max` V17), `flow_problem` (`metric_value` V12, `source_file_name` & `source_sheet_name` V16), `problem_group`, `flow_selected_technique`, `flow_step4_fmea` (`process_activity` V14), `flow_step4_pick_chart`, `flow_team_member`, `flow_selected_rc_method`, `flow_fishbone` (ตารางเดียว), `flow_five_whys_step` (แยกรายหมวด), `flow_rc_summary_detail`, `flow_step6_fmea` (`process_activity` V14), และ `flow_action_proposal` (`phase_found`) พร้อม foreign keys และ optimistic version locking
- `car_snapshot` และ `SnapshotFile` คงไว้เฉพาะเป็นแหล่งนำเข้าข้อมูล legacy/สำรองเท่านั้น ไม่ใช่ active business store
- รายละเอียดตารางทั้งหมดดูได้ที่ [er-diagram.md](er-diagram.md)

## ความปลอดภัย (ภายในเครือข่ายเท่านั้น)

- ไม่มีการยืนยันตัวตน: ทุกคนเลือกได้ว่าจะ "ทำงานในนามของ" ใคร — **ไม่เหมาะกับอินเทอร์เน็ตสาธารณะ**
- CSRF แบบ cookie-to-header (`XSRF-TOKEN` → `X-XSRF-TOKEN`), CSP `script-src 'self'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin`, ไม่เปิด CORS
- Session cookie HttpOnly + SameSite=Lax; actuator เปิดเฉพาะ `health`
- ลิงก์หลักฐานรับเฉพาะ http/https; CSV export ป้องกัน formula injection
- CAR Flow: สิทธิ์ระดับ Organization/Project ตรวจที่ backend ทุกคำขอ (403 `forbidden`); รหัสใน path ตรวจด้วย `@Pattern`; persistence ใช้ JPA/Hibernate และ React escape ข้อความทุกจุด (ไม่ใช้ `dangerouslySetInnerHTML`)
- LLM: ปิดเป็นค่าเริ่มต้น, API key อ่านจาก environment `ANTHROPIC_API_KEY` เท่านั้น, ต้องติ๊กยินยอมทุกครั้ง, ส่งรายละเอียดปัญหาเมื่อเปิด `send-problem-details` เท่านั้น, ข้อมูลปัญหาถูกครอบเป็นข้อมูล (กัน prompt injection) และผลลัพธ์ผ่าน schema เดียวกับข้อมูลผู้ใช้

## เวลาและรูปแบบวันที่

- Backend ใช้ `Clock` โซน `Asia/Bangkok` (ตั้งค่าได้ `car.timezone`) และส่งเวลาแบบ ISO-8601 พร้อม offset
- Frontend แสดงผลด้วย `Intl.DateTimeFormat` โซน Asia/Bangkok ปี พ.ศ. (ค่าเริ่มต้น) หรือ ค.ศ. ตามการตั้งค่า

## แนวทางต่อยอด

### เพิ่มระบบยืนยันตัวตน
- เปลี่ยน `SessionCurrentUserService` ให้อ่านผู้ใช้จาก `SecurityContext` (เช่น OIDC/SAML) แทน session attribute — ชั้น application/domain ไม่ต้องแก้
- ใน `SecurityConfig` เปลี่ยน `permitAll()` เป็น `authenticated()` และกำหนดสิทธิ์ตามบทบาท, ปิด dropdown "ทำงานในนามของ" หรือจำกัดให้ผู้ดูแลระบบใช้เพื่อ impersonate พร้อมบันทึก `onBehalfOf`

### ทำ relational schema ให้ละเอียดขึ้น
- CAR และ Settings ใช้ JPA aggregate entities ที่เก็บ payload เพื่อรักษา domain/API เดิม; สามารถ normalize child collections ตาม [ER diagram](er-diagram.md) ในระยะถัดไปเมื่อมี requirement/query ที่ต้องใช้
- CAR Flow ใช้ schema relational และ optimistic version compare-and-set บน SQL Server อยู่แล้ว

### MCP server (ยังไม่ได้ทำ)
- ประกอบ service จากโมดูล application เดียวกัน (ดู `CoreConfig`) และ implement `CurrentUserService` ที่คืน `Channel.MCP` และ `onBehalfOf` = ผู้ใช้ที่มอบหมาย
- เริ่มจาก tools แบบอ่านอย่างเดียว (list/detail/pareto/flows)
- AI ทำได้เพียง **ร่าง** (เช่น ร่างสาเหตุ ร่างมาตรการ ร่างสรุปการตัดสินใจ) — **ห้าม** อนุมัติ ยืนยันสาเหตุ ทบทวนประสิทธิผล หรือปิด CAR
- audit log ต้องบันทึกว่า AI กระทำในนามของผู้ใช้คนใด (`channel = MCP`, `onBehalfOf`)
