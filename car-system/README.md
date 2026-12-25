# ระบบ CAR (Causal Analysis and Resolution)

ระบบบริหารจัดการ CAR สำหรับใช้งานภายในเครือข่ายองค์กร มีสองเส้นทาง: **CAR Flow** (Organization CAR / Project CAR, 9 ขั้น: ขอบเขต → ตารางปัญหา → จัดกลุ่ม → Pareto หรือ chi-square → เลือกปัญหา → สาเหตุราก → ยืนยันสาเหตุ → มาตรการ → ประสิทธิผล) และ **workflow CAR เดิม** ตั้งแต่บันทึกปัญหา คัดเลือกปัญหาด้วย Pareto วิเคราะห์สาเหตุ วางแผนมาตรการ ตรวจประสิทธิผล ไปจนถึงปิด CAR และติดตามการเกิดซ้ำ

> ระบบนี้เป็นเครื่องมือช่วยเก็บหลักฐานและบังคับลำดับการทำงานตามกติกาที่กำหนด ไม่ได้รับรองว่าองค์กรเป็นไปตามมาตรฐานหรือโมเดลกระบวนการใด

## สารบัญ

- [โครงสร้าง](#โครงสร้าง)
- [สิ่งที่ต้องมี](#สิ่งที่ต้องมี)
- [เริ่มใช้งาน](#เริ่มใช้งาน)
- [การตั้งค่า](#การตั้งค่า)
- [การใช้งานหน้าจอ](#การใช้งานหน้าจอ)
- [ตัวอย่าง cURL](#ตัวอย่าง-curl)
- [การทดสอบ](#การทดสอบ)
- [Dependency และผลตรวจช่องโหว่](#dependency-และผลตรวจช่องโหว่)
- [ข้อจำกัด](#ข้อจำกัด)
- [แนวทางต่อยอด](#แนวทางต่อยอด-auth--ฐานข้อมูลจริง--mcp)

## โครงสร้าง

```
car-system/
├── backend/                 Maven project เดียว (Java 25, Spring Boot 4.1.2), package ราก `car`
│   └── src/main/java/car/
│       ├── domain/          โมเดล กติกา เครื่องคำนวณ, flow/ (CarFlow, ChiSquareTest, FlowValidator, rootcause/) — Java ล้วน
│       ├── application/     use case (CarWorkflowService, CarFlowService, ...) และ port (interface)
│       ├── infrastructure/  persistence ผ่าน Spring Data JPA/Hibernate, legacy snapshot import ผ่าน JDBC, seed, สถิติ, llm/
│       └── api/             REST API, DTO + Jakarta Validation, security, ให้บริการหน้าเว็บ (SPA)
├── frontend/car-ui/         Vite + React + TypeScript (CSS, ตารางลากคอลัมน์ และกราฟ SVG เขียนเอง)
│   └── src/styles/tokens.css  design tokens ที่เดียว (สี/ฟอนต์/ระยะ/มุม/เงา, ผ่าน WCAG AA)
├── docs/
│   ├── how-to-use-web.md            คู่มือการใช้งานเว็บไซต์ CAR ตั้งแต่ขั้นที่ 1–6, Action Proposal และ Export Excel
│   ├── how-to-use-excel-add-in.md   คู่มือติดตั้งและใช้งาน CAR Excel Add-in บน Windows
│   ├── web-flow.md                  Flowchart การใช้งานหน้าเว็บและขั้นตอน CAR Flow
│   ├── car-flow.md                  CAR Flow (Organization / Project / Product & Service), สูตร Pareto/Chi-square และ Sequence Diagram
│   ├── api.md                       สัญญา REST API ทั้งหมด (รวม /flows และ /workspace)
│   ├── architecture.md              สถาปัตยกรรม โครงสร้างแพ็กเกจ การเก็บข้อมูล SQL Server และความปลอดภัย
│   ├── er-diagram.md                ER diagram (Mermaid) ของตาราง SQL Server (Flyway V1–V16)
│   └── code-quality-report.md
└── scripts/
    ├── build                npm ci && npm run build แล้ว ./mvnw package → JAR เดียว
    └── dev                  รัน backend + Vite dev server พร้อมกัน
```

ทุกการแก้ไขข้อมูลผ่านชั้น application เท่านั้น (REST controller ไม่แตะ domain โดยตรง) จึงเพิ่มช่องทางอื่น เช่น MCP ได้โดยใช้กติกาชุดเดียวกัน

## สิ่งที่ต้องมี

| เครื่องมือ | เวอร์ชัน |
|---|---|
| JDK | 25 (ตั้ง `JAVA_HOME` ให้ชี้ไปที่ JDK 25) |
| Node.js | 22.22 ขึ้นไป (ทดสอบกับ 22.23.5) และ npm 10 |
| Maven | ไม่ต้องติดตั้ง ใช้ `./mvnw` ที่มากับโปรเจกต์ |
| Docker | Docker Engine พร้อม Docker Compose plugin (สำหรับรันทั้งระบบใน container) |

### รันทั้งระบบด้วย Docker

```powershell
cd car-system
if (-not (Test-Path .env)) { New-Item -ItemType File .env | Out-Null }
notepad .env # ตั้ง MSSQL_SA_PASSWORD เป็นรหัสผ่านที่แข็งแรง
# ถ้ามี PostgreSQL data ที่ต้องการย้าย ให้ทำ export ตามหัวข้อด้านล่างก่อน
docker compose up --build -d
```

เปิดเว็บที่ `http://localhost:8080`; ดู log ด้วย `docker compose logs -f app` และหยุดระบบด้วย `docker compose down` (ข้อมูล SQL Server ยังอยู่ใน volume `car-sqlserver-data`). อย่าใช้ `docker compose down -v` หากต้องการเก็บข้อมูล

Compose build frontend และ backend เป็น image เดียว รอ SQL Server healthy และสร้าง `car_system` กับ `car_system_test` ก่อนเริ่มแอป

### ย้าย snapshot จาก PostgreSQL เดิม

การเปลี่ยนฐานข้อมูลไม่ได้ย้ายข้อมูล PostgreSQL ให้โดยอัตโนมัติ ก่อนปิดหรือลบ container เดิม ให้ export แบบอ่านอย่างเดียว:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\export-postgres-snapshot.ps1
```

สคริปต์สร้างไฟล์ชื่อใหม่ใน `backend/data` โดยไม่แก้ฐานเดิมหรือเขียนทับไฟล์ จากนั้นตั้งค่า `CAR_DATA_FILE=/app/data/postgres-snapshot-<timestamp>.json` ใน `.env` ก่อนเริ่ม app ครั้งแรก เพื่อให้ระบบ import snapshot เข้า JPA entities บน SQL Server ที่ยังว่าง ตรวจข้อมูลใน SSMS ก่อนสลับมาใช้งานจริง

### รัน backend จากเครื่อง (local)

```powershell
cd car-system
if (-not (Test-Path .env)) { New-Item -ItemType File .env | Out-Null } # ตั้ง MSSQL_SA_PASSWORD ก่อน
docker compose up -d sqlserver sqlserver-init
$env:MSSQL_SA_PASSWORD = 'ใส่ค่าเดียวกับใน .env'
cd backend
.\mvnw.cmd spring-boot:run
```

Flyway ใช้ migration เฉพาะ SQL Server ที่ `db/migration/sqlserver`; migration PostgreSQL เดิมยังเก็บไว้ที่ `db/migration` เพื่อคงประวัติเดิม

## เริ่มใช้งาน

### สร้าง JAR เดียวแล้วรัน

```bash
cd car-system
./scripts/build                         # npm ci + build หน้าเว็บ แล้ว ./mvnw package (รันเทสต์ backend ด้วย)
java -jar backend/target/car-system.jar
# เปิด http://localhost:8080
```

ใช้ `SKIP_TESTS=1 ./scripts/build` เพื่อข้ามเทสต์ของ Maven

### โหมดพัฒนา

```bash
cd car-system
./scripts/dev
# หน้าเว็บ http://localhost:5173 (Vite proxy /api ไปที่ http://localhost:8080)
```

ไม่ได้ใช้ `@vitejs/plugin-react` (ไม่ได้รับอนุมัติ dependency) จึงใช้ JSX transform ในตัวของ Vite แทน ผลคือไม่มี React Fast Refresh: แก้ไฟล์แล้วหน้าเว็บจะ reload ทั้งหน้า

### ครั้งแรกที่เปิด

1. เปิดเว็บที่ `http://localhost:8080` จะพบฐานข้อมูล CAR 3 ส่วน (`CAR Organization Database`, `CAR Project Database`, `CAR Product & Service Database`) พร้อมปุ่มสลับธีม Light/Dark (ระบบนำเมนูเลือกผู้ใช้และหน้าตั้งค่าออกแล้ว ใช้งานได้ทันทีโดยไม่ต้องเลือกผู้ใช้)
2. ดูขั้นตอนการใช้งานหน้าเว็บแบบละเอียดได้ที่ [docs/how-to-use-web.md](docs/how-to-use-web.md) และวิธีติดตั้ง/ใช้งาน Excel Add-in ได้ที่ [docs/how-to-use-excel-add-in.md](docs/how-to-use-excel-add-in.md)
3. ข้อมูลโครงการเก็บในตาราง `car_project` และข้อมูลปัญหาตั้งต้นเก็บในตาราง `problem_record` บน SQL Server (สามารถนำเข้าข้อมูลจริงผ่าน SSMS หรือ Excel Add-in ได้ทันที)

## การตั้งค่า

ตั้งผ่าน environment variable หรือ `--ชื่อ=ค่า` ตอนรัน JAR

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `PORT` | `8080` | พอร์ต HTTP |
| `DATABASE_URL` | `jdbc:sqlserver://localhost:1433;databaseName=car_system;encrypt=true;trustServerCertificate=true` | JDBC URL ของ SQL Server |
| `DATABASE_USER` / `MSSQL_SA_PASSWORD` | `sa` / กำหนดใน `.env` | SQL Server Authentication; ห้าม commit รหัสผ่านจริง |
| `APP_PORT` | `8080` | พอร์ตหน้าเว็บที่ host เปิดให้เข้าถึงเมื่อใช้ Compose |
| `SQLSERVER_PORT` | `1433` | พอร์ต SQL Server ที่ host เปิดให้เข้าถึงเมื่อใช้ Compose |
| `CAR_DATA_FILE` | `./data/car-data.json` | ไฟล์เดิมสำหรับนำเข้าฐานข้อมูลครั้งแรก |
| `CAR_DATA_BACKUP_COUNT` | `10` | จำนวนไฟล์สำรองล่าสุดที่เก็บไว้ |
| `CAR_TIMEZONE` | `Asia/Bangkok` | เขตเวลาของระบบ |
| `CAR_LLM_ENABLED` | `false` | เปิดตัวสร้างสาเหตุรากด้วย Claude (ขั้นที่ 6 ของ CAR Flow) ต้องตั้ง `ANTHROPIC_API_KEY` ด้วย ถ้าไม่มี key ระบบใช้ตัวสร้างแบบกฎ |
| `ANTHROPIC_API_KEY` | – | API key (อ่านจาก environment เท่านั้น ห้ามใส่ในไฟล์ตั้งค่า) |
| `CAR_LLM_MODEL` | `claude-opus-5-5` | รุ่นโมเดล |
| `CAR_LLM_TIMEOUT_SECONDS` / `CAR_LLM_MAX_RETRIES` | `20` / `1` | timeout และจำนวนครั้งที่ลองใหม่ (เฉพาะข้อผิดพลาดชั่วคราว) แล้วใช้ตัวสร้างแบบกฎแทน |
| `CAR_LLM_SEND_PROBLEM_DETAILS` | `false` | ส่งรายละเอียดปัญหาให้ LLM (ปิด = ส่งแค่ชื่อหมวดและชื่อปัญหา) ผู้ใช้ต้องติ๊กยินยอมทุกครั้งอยู่แล้ว |

- ไฟล์ข้อมูลมี `schemaVersion` และ migrate อัตโนมัติตอนอ่าน (ไฟล์จาก schema ที่ใหม่กว่าโปรแกรมจะถูกปฏิเสธ ไม่เขียนทับ)
- วันเวลาใน API เป็น ISO-8601 พร้อม offset หน้าเว็บแสดงตามเวลา Asia/Bangkok และเลือกปี พ.ศ./ค.ศ. ได้ที่หน้าตั้งค่า (ค่าเริ่มต้น พ.ศ.)
- Import Excel ผ่าน **CAR Excel Add-in** อ่าน Active Worksheet (รองรับทั้ง `.xlsx` / `.csv`, สูงสุด 500 แถว / 50 คอลัมน์, มีคอลัมน์อื่นปนอยู่ได้ด้วย Auto-Match + Column Mapping, รองรับ `Metric Value` ทศนิยม 3 ตำแหน่ง, Merged Cells ในหน่วยความจำ, ส่งออกซ้ำแบบ Upsert และบันทึกชื่อไฟล์/ชีตต้นทาง); Export Excel บนหน้าเว็บส่งออก workbook แยกชีตครบ **Step 1–6** (รวมทุกเทคนิคใน Step 4, แยกชีตแต่ละวิธีใน Step 6 และแยกชีตแต่ละ **Action Proposal `AP#XX`**) ดู [คู่มือใช้งานเว็บ](docs/how-to-use-web.md) และ [คู่มือ Excel Add-in](docs/how-to-use-excel-add-in.md)
- Add-in production ต้องให้ `CAR_ADDIN_URL` ชี้ไปยัง HTTPS origin เดียวกับ CAR Web และตั้ง reverse proxy ให้ `/api/v1` ไปยัง backend; dev ใช้ `CAR_API_PROXY_TARGET` (ค่าเริ่มต้น `http://localhost:8080`). API ปัจจุบันยังไม่มี authentication จริง; actor selection ไม่ใช่การยืนยันตัวตน.

## การใช้งานหน้าจอ

ดูคู่มือการใช้งานหน้าเว็บฉบับเต็มได้ที่ [docs/how-to-use-web.md](docs/how-to-use-web.md)

| หน้า | สิ่งที่ทำได้ |
|---|---|
| ฐานข้อมูล CAR (3 ฐานข้อมูล) | `CAR Organization Database`, `CAR Project Database`, `CAR Product & Service Database` — แสดงรายการแบบการ์ดสะอาดตาพร้อมป้าย Status (`Initial CAR` / `List Problems` / `Categorize Problems` / `Calculate and Analyze Problems` / `Select Problems` / `Analyze Root Cause & Propose Action Proposals`), `Product`, สร้าง CAR ใหม่ (`CAR-20xx-xxxx`), เปิดแก้ไข หรือลบรายการ |
| CAR Flow (Steps 0, 1.1–1.4, 2) | `/flows/new` สร้าง (`ขั้นตอนที่ 0 : วิเคราะห์สาเหตุที่แท้จริงของปัญหา (Initial CAR)`), `/flows/{id}?step=N` ทำงานทีละขั้นพร้อม **Auto-Save**, Stepper (`1.1`–`1.4` อยู่ในกลุ่ม `Select Problems`, `2` อยู่ในกลุ่ม `Analyze Root Cause & Propose Action Proposals`), ข้ามขั้นที่ `1.4` ไปขั้นที่ `2` อัตโนมัติหากไม่เลือกเทคนิคเสริม, และ Export Excel แบบแยกชีตครบทุกขั้น ดู [docs/car-flow.md](docs/car-flow.md) |
| Action Proposal (`AP#XX`) | `/flows/{id}/action-proposals/{apId}` บันทึกรายละเอียด Action Proposal แยกราย `AP#01`, `AP#02`, ... (รันเลขต่อเนื่องข้ามทุกแท็บในขั้นที่ 6) |
| Excel Add-in | นำเข้าตารางปัญหาจาก Active Worksheet เข้าสู่ Step 2 พร้อม Auto-Match และ Column Mapping ดู [docs/how-to-use-excel-add-in.md](docs/how-to-use-excel-add-in.md) |

หลักการของหน้าจอ:
- **ไม่เขียนกติกาซ้ำในหน้าเว็บ** ปุ่มที่ทำไม่ได้จะถูกปิดพร้อมเหตุผลภาษาไทยจาก backend (`blockers`) และ backend ตรวจซ้ำทุกครั้ง
- แก้ไขชนกัน (version ไม่ตรง) ได้ 409 และหน้าเว็บแสดงแถบให้โหลดข้อมูลล่าสุด
- ยืนยันการกระทำสำคัญด้วย `<dialog>`, toast ใช้ `aria-live`, กราฟ SVG มี `<title>/<desc>` และตารางข้อมูลประกอบ, รองรับโหมดมืด
- ไม่ใช้ `dangerouslySetInnerHTML` ลิงก์ภายนอกรับเฉพาะ http/https และเปิดด้วย `rel="noopener noreferrer"`

## ตัวอย่าง cURL

API ใช้ cookie session และ CSRF แบบ cookie-to-header (`XSRF-TOKEN` → `X-XSRF-TOKEN`) ดูสัญญาเต็มที่ [docs/api.md](docs/api.md)

```bash
B=http://localhost:8080/api/v1
# 1) ขอ cookie XSRF-TOKEN และ CARSESSION
curl -s -c jar.txt -b jar.txt $B/session > /dev/null
T=$(awk '/XSRF-TOKEN/ {print $7}' jar.txt)
H=(-b jar.txt -c jar.txt -H "X-XSRF-TOKEN: $T" -H 'Content-Type: application/json')

# 2) ทำงานในนามของผู้รายงาน แล้วสร้าง CAR (ได้ 201 สถานะร่าง)
curl -s "${H[@]}" -X PUT -d '{"userId":"u-somchai"}' $B/session/actor > /dev/null
curl -s "${H[@]}" -X POST $B/cars -d '{
  "carLevel":"PROJECT","projectCode":"PRJ-ALPHA","carName":"defect หลุดไปถึงลูกค้า",
  "priority":"HIGH","relatedCarIds":[],"recurring":false,
  "problemCollection":{"description":"defect ที่ลูกค้าพบเพิ่มขึ้น","dataType":"Defect"}}'

# 3) รายการ CAR ที่เกินกำหนด เรียงตามความสำคัญ
curl -s -b jar.txt "$B/cars?overdue=true&sort=-priority&size=20"

# 4) ตัวเลือกการเปลี่ยนสถานะพร้อมเหตุผลที่ทำไม่ได้
curl -s -b jar.txt $B/cars/car-0001/transitions

# 5) ได้ 422 (กติกาธุรกิจ): ปิด CAR ที่ยังอยู่สถานะคัดกรอง
curl -s "${H[@]}" -X POST -d '{"version":1,"target":"CLOSED"}' $B/cars/car-0001/transitions

# 6) ได้ 409: ส่ง version เก่า
curl -s "${H[@]}" -X PUT $B/cars/car-0008 -d '{"version":0,"carLevel":"PROJECT","projectCode":"PRJ-BETA",
  "carCode":"CAR-2026-0008","carName":"x","priority":"LOW","relatedCarIds":[],"recurring":false}'

# 7) คำนวณ Pareto (54/3/1 → 93.10 / 98.28 / 100.00)
curl -s "${H[@]}" -X POST $B/pareto -d '{"items":[
  {"id":"a","no":1,"category":"A","frequency":54,"weight":1},
  {"id":"b","no":2,"category":"B","frequency":3,"weight":1},
  {"id":"c","no":3,"category":"C","frequency":1,"weight":1}]}'

# 8) ส่งออกรายงาน CSV
curl -s -b jar.txt -o cars.csv "$B/reports/export?type=cars"

# 9) ไม่ส่ง CSRF → 403
curl -s -o /dev/null -w '%{http_code}\n' -b jar.txt -X PUT -H 'Content-Type: application/json' \
     -d '{"userId":"u-wipa"}' $B/session/actor
```

## การทดสอบ

| ชุดทดสอบ | คำสั่ง | ผลล่าสุด (3 ธ.ค. 2569) |
|---|---|---|
| Backend (JUnit 6 + MockMvc + HTTP จริง) | `cd backend && ./mvnw test` | ผ่าน 117 เทสต์ — CAR Flow (chi-square เทียบตำรา/Commons Math, จัดกลุ่ม, ตรวจทุกขั้น, ตัวสร้างสาเหตุแบบกฎและ LLM ที่ mock พร้อม fallback, สิทธิ์ 403, API ครบ 9 ขั้น), ArchitectureTest, กติกาข้อ 1–16, state machine, Pareto/FMEA/สถิติ, migration, atomic write/backup, concurrency, สถานการณ์ workflow, สัญญา API, cookie/CSRF |
| Frontend unit (Vitest + Testing Library) | `cd frontend/car-ui && npm test` | ผ่าน 82 เทสต์ (23 ไฟล์) — Auto-Save (`useAutoSave`), ตารางลากคอลัมน์/แถว, FlowStepper, การตรวจข้อมูลทุกขั้น (รวม FMEA S/O/E ขั้น 1.3), จัดกลุ่ม, แก้ไขสาเหตุ (FMEA อัตโนมัติ + Fishbone + 5 Whys), กราฟ Pareto ปรับ XX/XX / Histogram พร้อม Normal curve / PICK Chart, FlowDatabaseTable (Product + Status), Excel Import/Export, contrast ของ design tokens, วันที่ (พ.ศ./ค.ศ.) |
| E2E (Playwright, ต่อ backend จริง) | `cd frontend/car-ui && npm run e2e` | ผ่าน 12 เทสต์ — CAR Flow: Project ครบ 9 ขั้น (ตรวจข้อมูลบล็อก, เหตุผลบังคับ, ลากคอลัมน์, จัดกลุ่มทีละรายการ/เลือกทั้งหมด, แก้ไข+Reset สาเหตุ 3 วิธี), Organization แบบหลายโครงการ (สลับเทคนิคแล้วขั้นที่ 4 เปลี่ยน) และแบบช่วงวันที่, คำเตือน expected < 5, ข้ามขั้นไม่ได้, /dashboard ไม่มีหน้า; ของเดิม: วงจรเต็มผ่านหน้าจอ (ร่าง→ปิด), ปุ่มถูกบล็อกพร้อมเหตุผล, ไม่ผ่าน→รอบใหม่, 409 จากสองแท็บ, สลับผู้ใช้, รีเซ็ต |
| Typecheck / lint | `npm run typecheck && npm run lint` | ผ่าน (TypeScript strict, ESLint strictTypeChecked, ห้าม `any`) |

E2E ต้อง build JAR ก่อน (`./scripts/build`) แล้ว Playwright จะเปิด JAR ที่พอร์ต 8091 พร้อมไฟล์ข้อมูลแยก (`e2e/.data`) และรีเซ็ตข้อมูลก่อนทุกเทสต์ ตัวแปรที่ใช้ได้: `JAVA_HOME`, `E2E_BASE_URL` (ใช้เซิร์ฟเวอร์ที่รันอยู่แล้ว — ข้อมูลจะถูกรีเซ็ต), `PLAYWRIGHT_CHROMIUM_PATH` (ใช้ Chromium ที่ติดตั้งไว้แล้ว) ถ้ายังไม่มีเบราว์เซอร์ของ Playwright ให้รัน `npx playwright install chromium`

## Dependency และผลตรวจช่องโหว่

### นโยบาย
- ใช้เฉพาะ dependency ที่อนุญาต และไม่ใช้เวอร์ชันที่ออกมาไม่ถึง 2 สัปดาห์ ณ วันที่เลือก (1 ธ.ค. 2569) — เช่น Spring Boot 4.1.3/4.2.0 ใหม่เกินไป จึงใช้ 4.1.2
- frontend ติดตั้งด้วย `npm install --before=2026-11-17` เพื่อให้ dependency ทางอ้อมอยู่ในกติกาเดียวกัน, `.npmrc` ตั้ง `save-exact`, commit `package-lock.json` และ build ด้วย `npm ci`
- TypeScript ใช้ 6.0.3 (ไม่ใช่ 7.x) เพราะ typescript-eslint 8.73 รองรับ TypeScript < 6.1

### Dependency หลัก
- **Backend (runtime 64 artifact):** Spring Boot 4.1.2 (Spring Framework 7.0.10, Spring Security 7.1.2, Tomcat 11.0.27), Jackson 3.1.7, Hibernate Validator 9.1.5, Apache Commons Math 3.6.1 — ทดสอบด้วย JUnit 6 ผ่าน `spring-boot-starter-test`
- **Frontend runtime:** react 19.3.1, react-dom 19.3.1, react-router 8.5.1
- **Frontend dev:** vite 8.3.8, vitest 5.1.0, typescript 6.0.3, eslint 10.15.0, typescript-eslint 8.73.0, @eslint/js 10.0.1, @playwright/test 1.65.1, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, jsdom 31.0.1, @types/react 19.3.0, @types/react-dom 19.3.0
- **เวอร์ชัน 2 ไม่เพิ่ม dependency ใหม่**: ไลบรารีที่แนะนำในข้อกำหนด (TanStack Table, dnd-kit, Recharts, React Hook Form + Zod, Anthropic Java SDK) ไม่ได้ใช้ — ตารางลากคอลัมน์ใช้ HTML5 drag-and-drop + ปุ่มแป้นพิมพ์, กราฟใช้ SVG เดิม, validation เป็นฟังก์ชัน pure ที่ทดสอบได้, LLM เรียกด้วย JDK `HttpClient` (เลือกโดยผู้ดูแลโปรเจกต์)
- dependency ที่ขอเพิ่มและได้รับอนุมัติ (devDependency เท่านั้น): jsdom, @types/react, @types/react-dom, typescript-eslint, @eslint/js, @testing-library/dom — ไม่ได้ใช้ jest-dom, user-event, @vitejs/plugin-react, eslint-plugin-react-hooks (ไม่ได้รับอนุมัติ)

### ผลตรวจ (14 ธ.ค. 2569)

| การตรวจ | ผล |
|---|---|
| `npm audit --omit=dev` (สิ่งที่อยู่ในหน้าเว็บจริง) | **0 ช่องโหว่** |
| `npm audit` (รวม dev) | **1 รายการ ระดับ low:** `minimatch` 11.0.9 ([GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)) มาทางอ้อมจาก eslint/typescript-eslint ใช้ตอนพัฒนาเท่านั้น — เวอร์ชันที่แก้ (11.0.10) ออก 30 พ.ย. 2569 19:39 UTC ยังไม่ครบ 2 สัปดาห์ ณ วันตรวจ อัปเดตได้ตามกติกาตั้งแต่ 15 ธ.ค. 2569 |
| `cross-spawn` (เดิม critical, [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)) | **แก้แล้ว** ด้วย `overrides` → 7.1.2 (ออก 29 พ.ย. 2569, ติดตั้งด้วย `npm install --before=2026-11-30`) |
| ตรวจช่องโหว่ dependency ของ Maven | **ยังไม่ได้ตรวจกับฐานข้อมูลช่องโหว่** — เครื่องที่ใช้พัฒนาเชื่อมต่อ OSV, OSS Index และ NVD ไม่ได้ (ถูกปิดโดย network policy) และไม่ได้เพิ่ม plugin ตรวจช่องโหว่ใน `pom.xml` เพราะต้องขออนุมัติ dependency ก่อน — ที่ตรวจแล้วคือรายการ dependency ทั้งหมดผ่าน `./mvnw dependency:list` (102 artifact รวม test) และทุกเวอร์ชันมาจาก BOM ของ Spring Boot 4.1.2 |

วิธีตรวจ Maven เองบนเครื่องที่เชื่อมต่ออินเทอร์เน็ตได้ (ไม่ต้องแก้ `pom.xml`):

```bash
cd backend
./mvnw -q dependency:list -DoutputFile=deps.txt -DappendOutput=true
# ทางเลือก 1: OSV-Scanner (https://google.github.io/osv-scanner/)
osv-scanner scan source -r .
# ทางเลือก 2: OWASP Dependency-Check เรียกจาก command line โดยไม่เพิ่มเข้า pom
./mvnw org.owasp:dependency-check-maven:check
```

หรือเปิด Dependabot alerts ใน GitHub repository นี้

## ข้อจำกัด

- **ไม่มีการยืนยันตัวตน**: ใครก็เลือก "ทำงานในนามของ" ผู้ใช้คนใดก็ได้ ใช้เฉพาะในเครือข่ายภายในที่ไว้ใจได้ ห้ามเปิดสู่อินเทอร์เน็ต
- **เก็บข้อมูลในหน่วยความจำ + ไฟล์ JSON**: เหมาะกับ instance เดียวและข้อมูลระดับหลักพัน CAR ไม่รองรับหลาย instance พร้อมกัน, ทุกการแก้ไขเขียนไฟล์ทั้งก้อน
- ไม่มีการอัปโหลดไฟล์หลักฐาน เก็บเป็นลิงก์ http/https ไปยังระบบเอกสารขององค์กร
- การแจ้งเตือนแสดงในหน้าเว็บเท่านั้น (ไม่มีอีเมล/แชต)
- สถิติในระบบมีเฉพาะสถิติเชิงพรรณนา, t-test (Welch/paired) และ Pearson correlation — สถิติขั้นสูงให้บันทึกผลจากเครื่องมือภายนอก
- ไม่มี React Fast Refresh ในโหมดพัฒนา (ดูหัวข้อโหมดพัฒนา)
- หน้าพิมพ์ใช้ความสามารถพิมพ์/บันทึก PDF ของเบราว์เซอร์ ไม่ได้สร้างไฟล์ PDF ฝั่ง server
- ทดสอบ E2E บน Chromium เท่านั้น
- CAR Flow กับ workflow CAR เดิมเป็นสองเส้นทางแยกกัน (ใช้ผู้ใช้/โครงการ/audit ร่วมกัน) ดูเหตุผลใน [docs/code-quality-report.md](docs/code-quality-report.md)

## แนวทางต่อยอด: auth / ฐานข้อมูลจริง / MCP

รายละเอียดอยู่ใน [docs/architecture.md](docs/architecture.md#แนวทางต่อยอด) สรุป:

**เพิ่มระบบยืนยันตัวตน**
- เปลี่ยน `SessionCurrentUserService` ให้อ่านผู้ใช้จาก `SecurityContext` (เช่น OIDC/SAML ขององค์กร) ชั้น application/domain ไม่ต้องแก้ เพราะเข้าถึงผู้ใช้ผ่าน `CurrentUserService` เท่านั้น
- ใน `SecurityConfig` เปลี่ยน `permitAll()` เป็น `authenticated()` แล้วเลิกใช้หรือจำกัด dropdown "ทำงานในนามของ" ให้ผู้ดูแลระบบใช้ impersonate พร้อมบันทึก `onBehalfOf`

**Persistence ปัจจุบัน**
- ใช้ Spring Data JPA โดย Hibernate เป็น provider กับ Microsoft SQL Server สำหรับ CAR, Settings, Audit Log, Problem Records และ CAR Flow
- CAR/Settings ใช้ JSON payload ต่อ aggregate; Audit Log/Problem Records เป็นแถว entity; CAR Flow ใช้ตาราง normalized ที่มี foreign keys
- Spring JDBC ใช้เฉพาะอ่าน snapshot/Flow legacy ใน one-time migration; `car_snapshot` ไม่ใช่แหล่งเขียน business data หลัง migration
- Flyway จัดการ schema; Hibernate ตรวจ mapping ด้วย `ddl-auto=validate`; version compare-and-set ทำในฐานข้อมูล


**MCP server สำหรับ AI**
- ประกอบ service จาก `car.application` ชุดเดียวกับ REST แล้ว implement `CurrentUserService` ที่คืน `Channel.MCP` และ `onBehalfOf` = ผู้ใช้ที่มอบหมายงาน
- เริ่มจาก tool อ่านอย่างเดียว (รายการ, รายละเอียด, Pareto, CAR Flow)
- **AI ทำได้เพียงร่าง** (ร่างสาเหตุ ร่างมาตรการ ร่างสรุปการตัดสินใจ) **ห้ามอนุมัติ** ยืนยันสาเหตุ ทบทวนประสิทธิผล หรือปิด CAR — การตัดสินใจต้องเป็นของคน
- audit log ต้องบันทึกว่า AI กระทำในนามของผู้ใช้คนใด (`channel = MCP`, `onBehalfOf`) ซึ่งโครงสร้าง audit รองรับแล้ว
