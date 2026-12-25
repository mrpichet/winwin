# สัญญา REST API — ระบบ CAR (Causal Analysis and Resolution)

เอกสารนี้คือสัญญาระหว่าง frontend (car-ui) กับ backend (`car.api` ใน car-system.jar) และเป็นฐานสำหรับ MCP server ในอนาคต

- **Base URL:** `/api/v1` (same-origin; ไม่เปิด CORS)
- **รูปแบบข้อมูล:** JSON UTF-8; วันที่ `YYYY-MM-DD`; วันเวลาเป็น ISO-8601 พร้อม offset เช่น `2026-12-01T10:15:00+07:00`
- **การยืนยันตัวตน:** ไม่มี. ผู้ใช้เลือก "ทำงานในนามของ" ด้วย `PUT /session/actor` ระบบเก็บไว้ใน HTTP session (cookie `CARSESSION`, HttpOnly, SameSite=Lax)
- **CSRF:** ทุกคำขอ `POST/PUT/DELETE` ต้องส่ง header `X-XSRF-TOKEN` ที่มีค่าเท่ากับ cookie `XSRF-TOKEN` (ได้จาก `GET /session`)
- **ช่องทาง (audit log):** frontend ส่ง header `X-Client-Channel: UI` ถ้าไม่ส่ง ระบบบันทึกเป็น `API` (ค่า `MCP` สงวนไว้ ไม่รับจาก header)
- **Optimistic concurrency:** ทุกคำขอที่แก้ไข CAR หรือ CAR Flow ต้องส่ง `version` ล่าสุด (ใน body; สำหรับ `DELETE` ส่งเป็น query `?version=`) ถ้าไม่ตรงได้ `409`

## 1. รูปแบบข้อผิดพลาด (RFC 9457 ProblemDetail)

Content-Type: `application/problem+json` ทุกกรณีมีฟิลด์ `type`, `title`, `status`, `detail`, `instance`, `code`

| สถานะ | `code` | ฟิลด์เพิ่ม | ความหมาย |
|---|---|---|---|
| 400 | `validation` | `errors: [{field, message}]` | ข้อมูลไม่ผ่านการตรวจ (Bean Validation หรือ domain) |
| 400 | `malformed` | `errors: [{field, message}]` | JSON อ่านไม่ได้ / ชนิดข้อมูลผิด / ขาดพารามิเตอร์ |
| 403 | – | – | ไม่มีหรือผิด CSRF token (ตอบโดย Spring Security) |
| 403 | `forbidden` | – | ผู้กระทำไม่มีสิทธิ์ดู/แก้ไข CAR Flow ระดับนั้น (Organization/Project) |
| 404 | `not-found` | – | ไม่พบ CAR / ข้อมูลย่อย / เส้นทาง API |
| 409 | `version-conflict` | `currentVersion` | ข้อมูลถูกแก้ไขโดยผู้อื่น ให้โหลดใหม่ |
| 422 | `business-rule` | `blockers: [..]`, `warnings: [..]` | ผิดกฎธุรกิจ (ข้อความภาษาไทยจาก Rules Engine) |
| 500 | `internal` | – | ข้อผิดพลาดภายใน (ข้อความทั่วไป ไม่เปิดเผยรายละเอียด) |

ตัวอย่าง 422:

```json
{
  "type": "https://car-system.local/problems/business-rule",
  "title": "ไม่สามารถดำเนินการได้",
  "status": 422,
  "detail": "ไม่อนุญาตให้ย้ายจากสถานะ \"คัดกรองแล้ว\" ไป \"ปิดแล้ว\" ตาม workflow",
  "instance": "/api/v1/cars/car-0001/transitions",
  "code": "business-rule",
  "blockers": ["ไม่อนุญาตให้ย้ายจากสถานะ \"คัดกรองแล้ว\" ไป \"ปิดแล้ว\" ตาม workflow"],
  "warnings": []
}
```

## 2. คำตอบมาตรฐานของการแก้ไข CAR: `CarDetailResponse`

ทุกคำขอที่แก้ไข CAR (POST/PUT/DELETE ภายใต้ `/cars/{id}`) ตอบรายละเอียดล่าสุดทั้งก้อน เพื่อให้ UI ได้ `version` ใหม่และตัวเลือกการเปลี่ยนสถานะที่คำนวณใหม่ทันที

```jsonc
{
  "car": { "id": "car-0001", "carCode": "CAR-2026-0001", "status": "TRIAGED", "version": 2,
           "currentRound": 1, "rounds": [ { "number": 1, "problemCandidates": [], "selectionHistory": [],
           "causes": [], "analyses": [], "actions": [] } ], "...": "..." },
  "pareto": { "rows": [ {"rank":1,"category":"...","frequency":54,"score":54,"cumulative":54,"cumulativePercent":93.10} ],
              "total": 58, "message": null },
  "analyses": { "1": [ { "artifact": {"id":"an-1","kind":"PARETO","data":{"type":"PARETO", "items":[]}}, "result": {}, "warnings": [] } ] },
  "transitions": [ { "target": "ANALYZING", "label": "เริ่มวิเคราะห์", "kind": "FORWARD", "allowed": true,
                     "blockers": [], "warnings": [], "requiresReason": false, "requiresReviewDate": false,
                     "requiresEvidence": false, "consequence": "..." } ],
  "alerts": [], "cost": { "copq": 0, "actionCost": 0, "netBenefit": 0, "benefitRatio": null },
  "selectionWarnings": [], "draftSummary": "...", "causeChecks": { "cause-1": {"allowed": true, "blockers": [], "warnings": []} },
  "candidatesEditable": { "allowed": false, "blockers": ["..."], "warnings": [] },
  "withinFollowUp": false, "followUpEnd": null,
  "warnings": ["คำเตือนจากการแก้ไขครั้งนี้ (ถ้ามี)"]
}
```

> UI ต้องไม่เขียนกฎธุรกิจซ้ำ ให้ใช้ `transitions[].allowed/blockers`, `causeChecks`, `candidatesEditable` ในการเปิด/ปิดปุ่มและอธิบายเหตุผล

## 3. Session

| Method | Path | Body | คำตอบ |
|---|---|---|---|
| GET | `/session` | – | `{actor, users, yearFormat, timezone, serverTime}` และออก cookie `XSRF-TOKEN` |
| PUT | `/session/actor` | `{userId}` | สถานะ session ใหม่ (400 ถ้าไม่พบผู้ใช้) |
| DELETE | `/session/actor` | – | 204 |

## 4. CAR

| Method | Path | Body / Query | หมายเหตุ |
|---|---|---|---|
| GET | `/cars` | `q, status, team, priority, ownerId, overdue, carLevel, projectCode, focusId, process, sort, page (0), size (20, ≤100)` | `Page<CarListItem>`: `{items, page, size, totalItems, totalPages}`; `sort` เช่น `-updatedAt`, `carCode`, `-score`, `dueDate` |
| POST | `/cars` | `CreateCarBody` | 201 + `CarDetailResponse` (สถานะ DRAFT, รอบที่ 1) |
| GET | `/cars/duplicates` | `name, description, excludeId` | CAR ที่อาจซ้ำ (≤5 รายการ, similarity) |
| GET | `/cars/{id}` | – | `CarDetailResponse` |
| PUT | `/cars/{id}` | `UpdateCarBody` (`version`, ข้อมูลทั่วไป) | เปลี่ยน CAR Level ทำให้การคัดเลือกปัญหาที่อนุมัติแล้วต้องอนุมัติใหม่ |
| GET | `/cars/{id}/transitions` | – | ตัวเลือกทั้งหมดพร้อม `allowed/blockers` |
| POST | `/cars/{id}/transitions` | `{version, target, reason?, expectedReviewDate?, evidence?[]}` | เปลี่ยนสถานะผ่าน Rules Engine |
| POST | `/cars/{id}/rounds` | `{version, reason, reselectProblems}` | เปิดรอบวิเคราะห์ใหม่ (เฉพาะ ANALYZING) |
| POST | `/cars/{id}/evidence` | `{version, evidence:{title,url,description,methodId}}` | URL ต้องเป็น http/https |
| DELETE | `/cars/{id}/evidence/{evidenceId}?version=` | – | |
| POST / PUT / DELETE | `/cars/{id}/metrics[/{metricId}]` | `MetricBody` (USL/LSL) | |
| PUT | `/cars/{id}/lessons` | `{version, lessons}` | |
| PUT | `/cars/{id}/costs` | `{version, items:[{type: PROBLEM|ACTION, label, quantity, unitCost, actionId?}]}` | แทนที่ทั้งชุด |
| POST | `/cars/{id}/recurrence-checks` | `{version, checkDate, recurred, note, evidenceUrl}` | ทำได้แม้ CAR ปิดแล้ว |
| GET | `/cars/{id}/audit` | – | audit log ของ CAR |
| GET | `/cars/{id}/workflow-evidence` | – | หลักฐานการทำงานตาม workflow |
| GET | `/cars/{id}/workflow-evidence/export` | – | CSV |

### ค่าของ `target` และชนิดการย้าย

`DRAFT → SUBMITTED → TRIAGED → ANALYZING → CAUSE_CONFIRMED → ACTION_PLANNED → ACTION_APPROVED → IN_PROGRESS → EFFECTIVENESS_CHECK → CLOSED`

| ชนิด (`kind`) | เงื่อนไขหลัก |
|---|---|
| `FORWARD` | ตามกฎข้อ 1–6, 13, 15 |
| `REJECT` → `REJECTED` | จาก SUBMITTED/TRIAGED เท่านั้น, ผู้ทบทวน, ต้องมีเหตุผล, สถานะสิ้นสุด |
| `HOLD` → `ON_HOLD` | จาก SUBMITTED ถึง EFFECTIVENESS_CHECK, ต้องมีเหตุผลและ `expectedReviewDate` (ไม่ใช่อดีต) |
| `RESUME` | กลับไป `previousStatus` เท่านั้น |
| `REANALYZE` / `REPLAN` | จาก EFFECTIVENESS_CHECK ไป ANALYZING / ACTION_PLANNED เมื่อมีมาตรการตรวจไม่ผ่าน (ไป ANALYZING เปิดรอบใหม่) |
| `REOPEN` | จาก CLOSED ไป ANALYZING ภายในช่วงติดตาม (ค่าเริ่มต้น 60 วัน), ผู้ทบทวน, เหตุผล + หลักฐาน, เปิดรอบใหม่ |

## 5. คัดเลือกปัญหา (Select Problem)

| Method | Path | Body |
|---|---|---|
| PUT | `/cars/{id}/problem-collection` | `{version, problemCollection:{periodLabel, periodStart, periodEnd, dataType, organizationalFocusId, remark, description, baselineRef}}` |
| POST | `/cars/{id}/problem-candidates` | `{version, no?, category, description, frequency, weight?, source}` |
| PUT | `/cars/{id}/problem-candidates/{candidateId}` | เหมือนด้านบน |
| DELETE | `/cars/{id}/problem-candidates/{candidateId}?version=` | – |
| POST | `/cars/{id}/problem-candidates/import` | `{version, csv, replace}` — คอลัมน์ `category,frequency,weight,description,source` (มีหัวตารางหรือไม่ก็ได้, ≤100 KB, ≤500 แถว) |
| GET | `/cars/{id}/pareto` | `ParetoResult` |
| GET | `/cars/{id}/problem-selection` | `{carVersion, latest, history, warnings, draftSummary, candidatesEditable}` |
| PUT | `/cars/{id}/problem-selection` | `{version, selectedCandidateIds, decisionSummary, rationale}` (ถ้าฉบับล่าสุดอนุมัติแล้ว จะสร้าง revision ใหม่) |
| POST | `/cars/{id}/problem-selection/approve` | `{version, approvedDate?}` — ผู้อนุมัติ: ระดับ ORGANIZATION = EPG, PROJECT = PM |
| POST | `/cars/{id}/problem-selection/return` | `{version, comment}` |

**Pareto:** `score = frequency × weight` เรียงมาก→น้อย (เสมอกันเรียงตาม frequency แล้วตาม no) `cumulativePercent` ปัดเศษ 2 ตำแหน่งแบบ HALF_UP ตัวอย่าง 54/3/1 → Cum. 54/57/58, Cum.% 93.10/98.28/100.00 ถ้าผลรวมเป็น 0 ได้ `cumulativePercent: null` พร้อม `message`

## 6. วิธีวิเคราะห์และผลวิเคราะห์

| Method | Path | Body |
|---|---|---|
| GET | `/analysis-methods?activeOnly=true` | แคตตาล็อก (Pareto, FMEA, Fishbone, 5 Whys, Process Map, Bottleneck, ODC, สถิติ) — `brainstorming: true` ไม่นับเป็นหลักฐาน |
| POST | `/cars/{id}/analyses` | `{version, kind, methodId, title, causeIds, data:{type: <KIND>, ...}}` |
| PUT | `/cars/{id}/analyses/{analysisId}` | เหมือนด้านบน |
| DELETE | `/cars/{id}/analyses/{analysisId}?version=` | – |
| POST | `/pareto` | `{items:[{id,no,category,frequency,weight}]}` คำนวณไม่บันทึก |
| POST | `/fmea` | `{items:[FmeaItem]}` → `{rows:[{item, rpn, highRpn, highSeverity, highSeverityLowRpn, missingRationale}], highSeverityLevel, rpnThreshold}` |
| POST | `/statistics` | `{data: StatisticsData}` → `{outcome, warnings}` |

`data.type` ที่รองรับ: `PARETO`, `FMEA`, `FISHBONE`, `FIVE_WHYS`, `ODC`, `BOTTLENECK`, `STATISTICS`, `EXTERNAL`

## 7. สาเหตุ (Causes)

| Method | Path | Body |
|---|---|---|
| POST | `/cars/{id}/causes` | `{version, description, category, methodIds, analysisIds, confidence?, confidenceRationale?}` |
| PUT | `/cars/{id}/causes/{causeId}` | เหมือนด้านบน (สาเหตุที่ยืนยันแล้วแก้ไม่ได้) |
| POST | `/cars/{id}/causes/{causeId}/evidence` | `{version, evidence}` |
| POST | `/cars/{id}/causes/{causeId}/request-confirmation` | `{version}` |
| POST | `/cars/{id}/causes/{causeId}/confirm` | `{version, comment}` — ผู้ทบทวนเท่านั้น |
| POST | `/cars/{id}/causes/{causeId}/return` | `{version, comment, exclude}` |

## 8. มาตรการและประสิทธิผล

| Method | Path | Body |
|---|---|---|
| POST | `/cars/{id}/actions` | `{version, causeId, title, description, ownerId, dueDate, kpi:{metricName, definition, dataSource, baseline, target, comparator: LTE|GTE|LT|GT, minSampleSize}, standardize}` |
| PUT / DELETE | `/cars/{id}/actions/{actionId}` | |
| POST | `/cars/{id}/actions/{actionId}/progress` | `{version, status: IN_PROGRESS|DONE}` |
| POST | `/cars/{id}/action-plan/return` | `{version, comment}` |
| POST | `/cars/{id}/actions/{actionId}/effectiveness-checks` | `{version, measuredValue, sampleSize, dataSource, sameDefinition, comment, evidence}` |
| POST | `/cars/{id}/effectiveness-checks/{checkId}/review` | `{version, verdict: PASS|FAIL, comment}` (PASS ทั้งที่ค่าไม่ถึงเกณฑ์ต้องมีความเห็น) |

## 9. อนุมัติ รายงาน

> `GET /dashboard` ถูกถอดออกในเวอร์ชัน 2 (ตอบ 404) — ข้อมูลสรุปที่ยังต้องใช้ย้ายไปอยู่ในรายงาน `recurring`

| Method | Path | หมายเหตุ |
|---|---|---|
| GET | `/approvals` | รายการรออนุมัติทุกชนิด พร้อม `check` (ผลตรวจกฎสำหรับผู้กระทำปัจจุบัน) |
| POST | `/approvals/decisions` | `{type, carId, version, targetId?, decision: APPROVE|RETURN|PASS|FAIL, comment?, approvedDate?, evidence?}` |
| GET | `/my-actions` | มาตรการของผู้กระทำปัจจุบัน |
| GET | `/notifications?all=false` | ใกล้/เกินกำหนด (CAR ที่พักแสดงเป็น PAUSED) |
| GET | `/lessons?q=` | บทเรียนจาก CAR ที่ปิดแล้ว |
| GET | `/costs` | ต้นทุนรายตัว + สูตร |
| GET | `/on-hold` | CAR ที่พักอยู่ |
| GET | `/reports/types` | `cars, actions, overdue, on-hold, causes, effectiveness, costs, recurring` |
| GET | `/reports/export?type=` | CSV UTF-8 BOM, ป้องกัน CSV injection (ค่าที่ขึ้นต้นด้วย `= + - @` ถูกใส่ `'` นำหน้า) |

## 10. การตั้งค่าและแคตตาล็อก

| Method | Path | Body |
|---|---|---|
| GET | `/settings` | `SettingsDto` (มี `version` ของการตั้งค่า) |
| PUT | `/settings` | `{version, ...ฟิลด์ที่ต้องการแก้}` (ฟิลด์ที่ไม่ส่งคงเดิม) — ผู้ดูแลระบบ |
| PUT | `/settings/users` | `{version, user}` |
| PUT | `/settings/projects` | `{version, project}` |
| PUT | `/settings/organizational-focus` | `{version, focus}` |
| PUT | `/settings/analysis-methods` | `{version, method}` |
| GET | `/catalog/organizational-focus?activeOnly=true` | |
| GET | `/projects?activeOnly=true` | |
| GET | `/users?activeOnly=true` | |
| POST | `/seed/reset` | รีเซ็ตเป็นข้อมูลตัวอย่าง — backend สำรองไฟล์ก่อนเสมอ ตอบ `{backup, message}` |

## 11. CAR Flow (Organization / Project CAR)

รายละเอียดขั้นตอน สูตร และ sequence diagram อยู่ใน [car-flow.md](car-flow.md) ทุกคำขอแก้ไขตอบ `FlowDetailResponse` ล่าสุด

| Method | Path | Body | ขั้น |
|---|---|---|---|
| GET | `/flows` | – | รายการที่ผู้กระทำดูได้: `[{id, code, title, level, scopeLabel, completedStep, updatedAt}]` |
| POST | `/flows` | `{title, level: ORGANIZATION|PROJECT, mode: PROJECTS|DATE_RANGE, projectCodes[], from?, to?, technique: PARETO|HYPOTHESIS}` → **201** | 1 |
| GET | `/flows/{id}` | – | – |
| PUT | `/flows/{id}/scope` | เหมือน POST + `version` | 1 |
| PUT | `/flows/{id}/problems` | `{version, problems: [{id, name, category, projectCode, description?, frequency, weight}], columnOrder[]}` | 2 |
| POST | `/flows/{id}/problems/import/preview` | `{version, rows: [{rowNumber, problemName, category, description, frequency, weight, projectId}]}` → `ProblemImportReport`; ไม่บันทึก | 2 |
| POST | `/flows/{id}/problems/import` | body เดียวกับ preview → `{report, flow}`; บันทึกเมื่อทุกรายการผ่านเท่านั้น, `422` เมื่อมีข้อผิดพลาด | 2 |
| POST | `/flows/{id}/groups/suggest` | – (ไม่บันทึก) → `[{id, name, problemIds[], origin: SYSTEM}]` | 3 |
| PUT | `/flows/{id}/groups` | `{version, groups: [{id, name, problemIds[], origin}]}` | 3 |
| PUT | `/flows/{id}/calculation` | `{version, technique, alpha: 0.01|0.05|0.1, weights: {groupId: 1–10}}` | 4 |
| PUT | `/flows/{id}/selection` | `{version, groupId, reason?}` (บังคับ `reason` เมื่อไม่ตรงกับ `analysis.recommendedGroupId`) | 5 |
| POST | `/flows/{id}/root-cause/generate` | `{version, method: FISHBONE|FIVE_WHYS|FMEA, useLlm, llmConsent}` | 6 |
| PUT | `/flows/{id}/root-cause` | `{version, analysis: {method, items: [RootCauseItem]}}` (`source` ที่ส่งมาถูกละทิ้ง ระบบกำหนดเอง) | 6 |
| POST | `/flows/{id}/root-cause/reset` | `{version}` → `current` = `system` | 6 |
| PUT | `/flows/{id}/causes` | `{version, causes: [{id, text, kind: OCCURRENCE|ESCAPE, rootCauseItemId?}]}` | 7 |
| PUT | `/flows/{id}/actions` | `{version, actions: [{id, title, details, ownerId, dueDate, causeIds[]}], confirm: true}` | 8 |
| PUT | `/flows/{id}/effectiveness` | `{version, measures: [{id, metric, before, after, lowerIsBetter}], checkedOn, conclusion?}` | 9 |
| GET | `/flows/workspaces/summary` | – → สรุป metadata ขั้น 1 และวันประชุม CAR สำหรับแสดงในหน้ารายการ 3 ฐานข้อมูล | 1, 6 |
| GET | `/flows/{id}/workspace` | – → โหลดข้อมูล relational ของ Step 1 / 4 / 6 และ Action Proposals ทั้งหมด | 1, 4, 6 |
| PUT | `/flows/{id}/workspace` | `FlowWorkspaceDto` → บันทึก metadata ขั้น 1, เทคนิคขั้น 4 (FMEA/Pick Chart), ข้อมูลขั้น 6 (CAR Info, Team, Fishbone, 5 Whys, Summary Detail, Step 6 FMEA) ลง SQL Server | 1, 4, 6 |
| GET | `/flows/{id}/action-proposals/{apId}` | – → โหลดรายละเอียด Action Proposal (`AP#01`, `AP#02`, ...) | 6 (AP) |
| PUT | `/flows/{id}/action-proposals/{apId}` | `ActionProposalDto` → บันทึก/อัปเดตรายละเอียด Action Proposal ลงตาราง `flow_action_proposal` | 6 (AP) |

การนำเข้าปัญหาผ่าน Excel Add-in ส่งข้อมูลไปยัง `/flows/{id}/problems/import/preview` และ `/flows/{id}/problems/import`:

- Add-in อ่าน Active Worksheet รองรับสูงสุด **500 แถว** และ **50 คอลัมน์** — ไม่บังคับลำดับคอลัมน์และสามารถมีคอลัมน์อื่นปนอยู่ได้ ระบบจับคู่หัวคอลัมน์อัตโนมัติ (Auto-Match ทั้งไทยและอังกฤษ) ข้ามคอลัมน์ที่ไม่เกี่ยวข้อง และให้ผู้ใช้ปรับ **Column Mapping** เองได้
- Add-in โหลด `version` ล่าสุดของ CAR ให้อัตโนมัติก่อน Preview/Confirm เพื่อป้องกัน 409 conflict และไม่มี dropdown เลือก actor แล้ว
- `frequency` ต้องเป็นจำนวนเต็มตามกฎ Step 2; `weight` ส่งเป็นข้อความตัวเลขเพื่อรักษาทศนิยม (`DECIMAL(38,18)`); ใน Excel Add-in แนะนำตั้ง Format เซลล์ Weight เป็น Text หากมีนัยสำคัญเกิน 15 หลัก
- `category` เป็นข้อความอิสระ; `projectId` ต้องอ้างถึงโครงการที่ active ในตาราง `car_project` และอยู่ในขอบเขตของ CAR
- Preview ไม่บันทึก; confirmation ตรวจซ้ำทั้งชุดและบันทึกแบบ transaction ผ่าน `CarFlowService`; validation error ตอบ `422` พร้อมผลรายแถว ไม่มี partial import

CAR Web ส่งออก CAR Flow แต่ละรายการเป็นไฟล์ `.xlsx` แยกชีตครบตั้งแต่ **Step 1 ถึง Step 6**: `Step 1 Scope & Setup`, `Step 2 Problem Table`, `Step 3 Problem Grouping`, `Step 4 Calculation & Analysis` (รวม Pareto, Chi-square, Histogram, FMEA และ Pick Chart ไว้ในชีตเดียว), `Step 5 Problem Selection`, `Step 6 CAR Information`, แยกชีตตามวิธีที่เลือกในขั้นที่ 6 (`Step 6 - Fishbone (6M)`, `Step 6 - 5 Whys`, `Step 6 - FMEA`), และแยก **1 ชีตต่อ 1 Action Proposal (`AP#01`, `AP#02`, ...)** การส่งออกแสดงข้อมูลที่มีอยู่โดยไม่บังคับให้ทุกขั้นครบก่อน

Add-in ต้องโฮสต์บน HTTPS origin เดียวกับ CAR Web/API เพื่อใช้ session cookie และ CSRF token เดิม โดย reverse proxy ต้องส่งต่อ `/api/v1` ไป backend และคง cookie/session headers ไว้ ไม่เปิด CORS แบบ wildcard. ระบบปัจจุบันไม่มีการยืนยันตัวตนจริง; actor selection เป็นการเลือกผู้กระทำใน session ไม่ใช่ authentication. อย่าเผยแพร่ Add-in สู่ผู้ใช้ภายนอกจนกว่าจะมี identity provider และการอนุญาตระดับผู้ใช้ที่เหมาะสม.

`RootCauseItem` เป็นรูปแบบเรียบเดียวกันทุกวิธี (ช่องที่ไม่เกี่ยวเป็น `null`):
- `/flows/{id}/problems/import/preview` และ `/flows/{id}/problems/import` รองรับ `metricValue` (ทศนิยมสูงสุด 3 ตำแหน่ง), `sourceFileName`, `sourceSheetName` และระบบ Upsert เมื่อ re-export ซ้ำจาก Excel Add-in
- `/flows/{id}/workspace` ซิงก์ `product`, `approvedBy`, `approvedDate`, `selectedTechniques` (บังคับ `FMEA` ลำดับแรกเสมอ), `step4FmeaScores` (รวม `processActivity`), และ `step6FmeaRows` (รวม `processActivity`)
- `{id, source, category (6M), cause, level, question, answer, failureMode, effect, severity, occurrence, detection (Escaping Detection E), rpn}`

`FlowDetailResponse` (ฟิลด์หลัก):

```json
{
  "id": "flow-…", "code": "FLOW-2026-0002", "title": "…", "level": "PROJECT",
  "scope": {"level": "PROJECT", "mode": "PROJECTS", "projectCodes": ["PRJ-ALPHA"], "from": null, "to": null},
  "technique": "HYPOTHESIS", "alpha": 0.05,
  "problems": [ … ], "columnOrder": ["id", "name", "category", "projectCode", "description", "frequency", "weight"],
  "groups": [ … ], "weights": {"g-1": 3.0},
  "analysis": {
    "technique": "HYPOTHESIS",
    "scores": [{"groupId": "g-1", "name": "Testing", "frequency": 17, "weight": 3.0, "score": 51.0}],
    "pareto": null,
    "chiSquare": {"alpha": 0.05, "rows": [{"groupId": "g-1", "name": "Testing", "observed": 17, "expected": 10.4, "residual": 2.05, "significant": true}],
                  "chiSquare": 9.81, "degreesOfFreedom": 4, "pValue": 0.0438, "criticalResidual": 1.96,
                  "rejectH0": true, "testable": true, "conclusion": "ปฏิเสธ H0 …", "warnings": []},
    "recommendedGroupId": "g-1", "recommendationReason": "…"
  },
  "selection": {"groupId": "g-1", "recommendedGroupId": "g-1", "followsResult": true, "reason": null},
  "rootCause": {"system": {"method": "FISHBONE", "items": [ … ]}, "current": { … }, "generator": "SYSTEM_RULE", "note": null, "generatedAt": "…"},
  "causes": [ … ], "actions": [ … ], "actionsConfirmed": true,
  "proposal": {"problemName": "Testing", "frequency": 17, "score": 51.0, "causes": [ … ], "actions": [ … ], "lastDueDate": "2027-01-15"},
  "effectiveness": {"measures": [{"id": "m-1", "metric": "…", "before": 8, "after": 3, "lowerIsBetter": true, "improved": true, "changePercent": 62.5}],
                    "checkedOn": "2026-12-01", "conclusion": "…", "effective": true},
  "completedStep": 9, "version": 12, "canEdit": true, "llmAvailable": false
}
```

ข้อผิดพลาดที่พบบ่อย: 400 `validation` (กติกาของขั้น เช่น `errors[0].field = "reason"`), 400 `validation` ที่ `errors[0].field = "step"` (ข้ามขั้น: "กรุณาทำขั้นที่ N … ก่อน"), 403 `forbidden`, 404 `not-found`, 409 `version-conflict`

## 12. ตัวอย่าง cURL

```bash
B=http://localhost:8080/api/v1
# 1) ขอ cookie XSRF-TOKEN
curl -s -c jar.txt -b jar.txt $B/session > /dev/null
T=$(awk '/XSRF-TOKEN/ {print $7}' jar.txt)
# 2) ทำงานในนามของ EPG
curl -s -c jar.txt -b jar.txt -X PUT -H "X-XSRF-TOKEN: $T" -H 'Content-Type: application/json' \
     -d '{"userId":"u-prasert"}' $B/session/actor
# 3) รายการ CAR หน้าแรก
curl -s -b jar.txt "$B/cars?size=5&sort=-updatedAt"
# 4) ได้ 422: พยายามปิด CAR ที่ยังอยู่สถานะคัดกรอง
curl -s -b jar.txt -X POST -H "X-XSRF-TOKEN: $T" -H 'Content-Type: application/json' \
     -d '{"version":1,"target":"CLOSED"}' $B/cars/car-0001/transitions
# 5) ไม่ส่ง CSRF → 403
curl -s -o /dev/null -w '%{http_code}\n' -b jar.txt -X PUT -H 'Content-Type: application/json' \
     -d '{"userId":"u-wipa"}' $B/session/actor
```
