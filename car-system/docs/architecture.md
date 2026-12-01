# สถาปัตยกรรมระบบ CAR

## ภาพรวม

```
┌──────────────────────────┐   same-origin /api/v1    ┌──────────────────────────────────────────┐
│ car-ui (React + Vite)    │ ───────────────────────▶ │ car-api (Spring Boot, JAR เดียว)         │
│  - ไม่มีกฎธุรกิจ           │  JSON + CSRF header      │  Controller → DTO → Application service │
│  - แสดง blockers จาก API  │ ◀─────────────────────── │  ProblemDetail, Security, SPA fallback  │
└──────────────────────────┘                          └───────────────┬──────────────────────────┘
                                                                       │ เรียกผ่าน interface (port)
                                     ┌─────────────────────────────────▼─────────────────────────┐
                                     │ car-application                                            │
                                     │  CarWorkflowService (จุดแก้ไขเดียว) · CarQueryService      │
                                     │  SettingsService · AnalysisMethodService · ReportService   │
                                     │  ports: CarRepository, SettingsRepository, AuditLog,       │
                                     │         CurrentUserService, DataAdminPort                  │
                                     └───────────────┬───────────────────────────┬────────────────┘
                                                     │ ใช้                        │ implement
                              ┌──────────────────────▼─────────┐   ┌──────────────▼──────────────────┐
                              │ car-domain (Java ล้วน)          │   │ car-infrastructure               │
                              │  entities/records/enums        │   │  InMemoryCarRepository (RWLock)  │
                              │  CarRules, CarStateMachine     │   │  SnapshotFile (atomic, backup)   │
                              │  Pareto/FMEA/ODC/Cost calc     │   │  SnapshotMigrator (schemaVersion)│
                              │  StatisticsService (interface) │   │  CommonsMathStatisticsService    │
                              └────────────────────────────────┘   │  SeedData                        │
                                                                    └──────────────────────────────────┘
```

กฎการพึ่งพา: `domain ← application ← infrastructure ← api` (ลูกศรชี้ไปยังสิ่งที่ถูกพึ่งพา)
`car-domain` ไม่มี dependency ภายนอก (ไม่มี Spring, ไม่มี Jackson annotation) — mapping JSON ทำด้วย mix-in ใน infrastructure

## โมดูล

| โมดูล | หน้าที่ | Dependency หลัก |
|---|---|---|
| car-domain | Entity, value object (record), enum, sealed interface `AnalysisData`, Rules Engine (`CarRules.canTransition` คืน `RuleResult(allowed, blockers, warnings)`), เครื่องคำนวณ | JDK เท่านั้น (+JUnit สำหรับทดสอบ) |
| car-application | Use case: `CarWorkflowService` เป็นจุดเดียวที่เปลี่ยนแปลง CAR (ตรวจผู้กระทำ → ตรวจข้อมูล → Rules → บันทึกแบบ optimistic → audit log พร้อมช่องทาง), query/report services, ports | car-domain |
| car-infrastructure | ที่เก็บข้อมูลในหน่วยความจำ + JSON snapshot, migration, backup, สถิติ (Apache Commons Math), seed | car-application, Jackson, commons-math3 |
| car-api | REST, DTO record, mapper, ProblemDetail, Spring Security, session actor, ให้บริการ SPA | Spring Boot starters (webmvc, validation, actuator, security) |

## ลำดับการแก้ไขข้อมูล (เช่น เปลี่ยนสถานะ)

1. Controller รับ `TransitionBody` (Bean Validation: ต้องมี `version`, `target`)
2. `CarWorkflowService.transition()` → `MutationSupport.mutate()`
   1. ต้องมีผู้กระทำจาก `CurrentUserService` (ไม่มีได้ 422 "กรุณาเลือกผู้ใช้...")
   2. โหลดสำเนา CAR และตรวจ `version` (ไม่ตรงได้ 409)
   3. เรียก `CarRules.canTransition(car, request, ctx)` — ถ้ามี blockers ได้ 422 พร้อมข้อความไทย
   4. ทำ side effect (เช่น เปิดรอบใหม่, บันทึก previousStatus, ปิดรอบ)
   5. `repo.update(car, expectedVersion)` ภายใต้ write lock (version +1) และเขียน snapshot แบบ atomic
   6. เขียน `AuditEntry` (actor, channel UI/API/MCP/SYSTEM, onBehalfOf)
3. Controller ตอบ `CarDetailResponse` ที่คำนวณ transitions ใหม่

## การเก็บข้อมูล

- ข้อมูลทั้งหมดอยู่ในหน่วยความจำหลัง interface (`CarRepository` ฯลฯ) ป้องกันด้วย `ReentrantReadWriteLock`; อ่านคืน deep copy เสมอ
- ทุกการแก้ไขเขียน snapshot JSON (Jackson) แบบ atomic: เขียนไฟล์ชั่วคราวในโฟลเดอร์เดียวกัน → `ATOMIC_MOVE`
- ก่อนเขียนทับ สำรองไฟล์เดิมไปที่ `backups/` และเก็บล่าสุด N ไฟล์ (`car.data.backup-count`)
- `schemaVersion` (ปัจจุบัน 3) — ตอนอ่าน `SnapshotMigrator` ย้ายข้อมูลทีละขั้น (v1→v2→v3) และสำรองไฟล์เดิมด้วย tag `migrate-vN`
- `POST /seed/reset` สำรองไฟล์ (tag `before-reset`) แล้วโหลดข้อมูลตัวอย่าง

## ความปลอดภัย (ภายในเครือข่ายเท่านั้น)

- ไม่มีการยืนยันตัวตน: ทุกคนเลือกได้ว่าจะ "ทำงานในนามของ" ใคร — **ไม่เหมาะกับอินเทอร์เน็ตสาธารณะ**
- CSRF แบบ cookie-to-header (`XSRF-TOKEN` → `X-XSRF-TOKEN`), CSP `script-src 'self'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin`, ไม่เปิด CORS
- Session cookie HttpOnly + SameSite=Lax; actuator เปิดเฉพาะ `health`
- ลิงก์หลักฐานรับเฉพาะ http/https; CSV export ป้องกัน formula injection

## เวลาและรูปแบบวันที่

- Backend ใช้ `Clock` โซน `Asia/Bangkok` (ตั้งค่าได้ `car.timezone`) และส่งเวลาแบบ ISO-8601 พร้อม offset
- Frontend แสดงผลด้วย `Intl.DateTimeFormat` โซน Asia/Bangkok ปี พ.ศ. (ค่าเริ่มต้น) หรือ ค.ศ. ตามการตั้งค่า

## แนวทางต่อยอด

### เพิ่มระบบยืนยันตัวตน
- เปลี่ยน `SessionCurrentUserService` ให้อ่านผู้ใช้จาก `SecurityContext` (เช่น OIDC/SAML) แทน session attribute — ชั้น application/domain ไม่ต้องแก้
- ใน `SecurityConfig` เปลี่ยน `permitAll()` เป็น `authenticated()` และกำหนดสิทธิ์ตามบทบาท, ปิด dropdown "ทำงานในนามของ" หรือจำกัดให้ผู้ดูแลระบบใช้เพื่อ impersonate พร้อมบันทึก `onBehalfOf`

### ย้ายไปฐานข้อมูลจริง
- เขียน implementation ใหม่ของ `CarRepository`, `SettingsRepository`, `AuditLogRepository`, `DataAdminPort` (เช่น JDBC/JPA) ใน infrastructure
- ใช้คอลัมน์ `version` สำหรับ optimistic locking (`UPDATE ... WHERE id=? AND version=?`) แทน write lock
- ใช้ snapshot JSON ปัจจุบันเป็นแหล่งนำเข้าข้อมูลครั้งแรก

### MCP server (ยังไม่ได้ทำ)
- ประกอบ service จากโมดูล application เดียวกัน (ดู `CoreConfig`) และ implement `CurrentUserService` ที่คืน `Channel.MCP` และ `onBehalfOf` = ผู้ใช้ที่มอบหมาย
- เริ่มจาก tools แบบอ่านอย่างเดียว (list/detail/dashboard/pareto)
- AI ทำได้เพียง **ร่าง** (เช่น ร่างสาเหตุ ร่างมาตรการ ร่างสรุปการตัดสินใจ) — **ห้าม** อนุมัติ ยืนยันสาเหตุ ทบทวนประสิทธิผล หรือปิด CAR
- audit log ต้องบันทึกว่า AI กระทำในนามของผู้ใช้คนใด (`channel = MCP`, `onBehalfOf`)
