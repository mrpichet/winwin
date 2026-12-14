# Code Quality Report — CAR System v2

วันที่: 3 ธ.ค. 2569 · branch `feature/car-flow-v2`

รายงานนี้บอกสิ่งที่ทำได้จริงและสิ่งที่ยังไม่ได้ทำ ตัวเลขทุกตัวมาจากการรันในเครื่อง build ของงานนี้ ระบบนี้ **ไม่ได้อ้างว่า "CMMI compliant"** แนวคิด CAR ใช้เป็นกรอบการทำงานเท่านั้น

## ผลการตรวจ

| รายการ | ผล |
|---|---|
| Backend `./mvnw test` (JUnit 6) | 117 tests ผ่านทั้งหมด (CAR เดิม + CAR Flow + ArchitectureTest + LLM transport) |
| Frontend `npm run typecheck` (TS strict) | ผ่าน |
| Frontend `npm run lint` (typescript-eslint strict-type-checked) | ผ่าน ไม่มี warning |
| Frontend `npm test` (Vitest + Testing Library) | 45 tests ผ่าน |
| Playwright `npm run e2e` (Chromium headless, timeout 60000) | 12 tests ผ่าน (CAR Flow 6 + ของเดิม 6) |
| `scripts/build` (npm ci + vite build + mvn package) | ผ่าน ได้ `backend/target/car-system.jar` |
| WCAG AA contrast ของ design tokens (`tokens.test.ts`) | ผ่านทั้งโหมดสว่างและมืด (ข้อความ ≥ 4.5:1, เส้นขอบ/สีกราฟ ≥ 3:1) |
| ค้น `com.example` ทั้ง repo | ไม่พบ |

## การตัดสินใจหลัก

1. **CAR Flow เป็น aggregate ใหม่ (`CarFlow`) แยกจาก workflow CAR เดิม** (`Car`, สถานะ DRAFT → CLOSED, approval, cost, lesson)
   - เหตุผล: ข้อกำหนดบอกว่า "ห้ามลบหรือแก้ฟีเจอร์ที่ไม่เกี่ยวข้อง" และ workflow เดิมมีหน้าจอ รายงาน และ E2E ที่ใช้งานอยู่
   - ผลที่ตามมา: ตอนนี้มีสองเส้นทาง (`/cars` และ `/flows`) ใช้ค่าตั้งค่า ผู้ใช้ โครงการ และ audit log ร่วมกัน และ rule-based generator ดึงสาเหตุที่ยืนยันแล้วจาก CAR เดิมมาใช้ด้วย
   - ถ้าจะรวมเป็นเส้นทางเดียว ต้องออกแบบการย้ายข้อมูลและตกลงกันอีกครั้ง
2. **ไม่มีฐานข้อมูลและไม่มี Flyway**
   - ข้อมูลอยู่ในหน่วยความจำและบันทึกเป็น JSON snapshot (ตามระบบเดิม)
   - "migration" คือ `SnapshotMigrator` v3 → v4 ซึ่งสำรองไฟล์ก่อนเขียนทับ
3. **ไม่เพิ่ม dependency ใหม่** (frontend และ backend) ตามกติกาของโปรเจกต์
   - ไลบรารีที่ข้อกำหนดแนะนำ (TanStack Table, dnd-kit, Recharts, React Hook Form + Zod) **ไม่ได้ใช้** ทำเองแทนดังนี้:
     - ตารางลากคอลัมน์: HTML5 drag-and-drop + ปุ่มย้ายด้วยแป้นพิมพ์
     - กราฟ: SVG ต่อยอดจาก `ChartFrame` เดิม
     - ฟอร์ม/validation: ฟังก์ชันตรวจแบบ pure ใน `flowValidation.ts` ซึ่งทดสอบได้และใช้กติกาเดียวกับ backend
   - แลกมาด้วยโค้ดที่ต้องดูแลเองมากขึ้น
4. **LLM เรียกผ่าน JDK `HttpClient`** (Pichet เลือกบนการ์ดตัดสินใจ) แทน official Java SDK เพื่อไม่เพิ่ม dependency
   - ปิดเป็นค่าเริ่มต้น
   - ไม่ได้ทดสอบกับ API จริงในงานนี้ (ทดสอบด้วย mock transport และ HTTP server จำลอง)
5. **chi-square เขียนด้วย Java ล้วนใน domain** เพราะ domain ห้ามพึ่ง library
   - ทดสอบเทียบค่าตาราง ตัวอย่างในตำรา และ Apache Commons Math

## จุดแข็ง

- Domain เป็น Java ล้วน ใช้ฟีเจอร์ Java สมัยใหม่:
  - record
  - sealed interface (`RootCauseAnalysis`, `RootCauseItem`)
  - switch expression และ pattern matching
- `ArchitectureTest` กันการ import ข้ามชั้น
- ทุกการแก้ไข CAR Flow ผ่านแม่แบบเดียวกัน (`CarFlowService.mutate`) ตามลำดับ:
  1. ผู้กระทำ
  2. สิทธิ์
  3. version (409)
  4. ขั้นที่ไปถึงได้
  5. ตรวจข้อมูล (400)
  6. บันทึก
  7. audit log
- ตรวจข้อมูลสองชั้น (UI ไม่ให้กดไปต่อ และ backend ตรวจซ้ำเสมอ) และ E2E ยืนยันว่าบล็อกจริง
- ที่มาของรายการสาเหตุราก (`source`) backend เป็นผู้กำหนด ไม่เชื่อค่าจาก client
- การเข้าถึง:
  - ทุกช่องกรอกมี label และ aria
  - ตารางลากคอลัมน์ใช้แป้นพิมพ์ได้และประกาศผลผ่าน `aria-live`
  - กราฟมี `<title>`/`<desc>`, tooltip เมื่อ focus และตารางข้อมูลประกอบ
  - ไม่สื่อความหมายด้วยสีอย่างเดียว (มีป้าย "★ Vital", "*", "✓ ดีขึ้น" กำกับ)

## ข้อจำกัดและหนี้ทางเทคนิค (ตามจริง)

| เรื่อง | รายละเอียด |
|---|---|
| ไม่มีการยืนยันตัวตน | ใช้ "ทำงานในนามของ" ตามระบบเดิม สิทธิ์ Organization/Project จึงกันได้เฉพาะผู้ใช้ที่ไม่ปลอมตัว เหมาะกับเครือข่ายภายในเท่านั้น |
| ขนาด bundle | `vite build` เตือนว่า chunk หลักเกิน 500 kB (ยังไม่ได้แยก route ด้วย dynamic import) |
| `CarFlowService` | ไฟล์ใหญ่ (หลายขั้นในคลาสเดียว) อ่านง่ายเพราะใช้แม่แบบเดียวกัน แต่ควรแยกเป็นตัวจัดการต่อขั้นถ้ามีขั้นเพิ่ม |
| Grouping | ใช้ความคล้ายของชื่อแบบ bigram Jaccard (เกณฑ์ 0.5 / 0.3) ไม่เข้าใจความหมาย ผู้ใช้ต้องตรวจทุกครั้ง (ซึ่งเป็นขั้นบังคับอยู่แล้ว) |
| Rule-based root cause | แม่แบบ 6M/5 Whys/FMEA ตามคำสำคัญ เป็นจุดเริ่มสำหรับผู้ใช้แก้ ไม่ใช่การวิเคราะห์จริง |
| Responsive | ตรวจด้วยภาพหน้าจอที่ 1280 px และ 390 px สำหรับขั้นที่ 2, 4 และ 9 เท่านั้น ยังไม่ได้ทดสอบอัตโนมัติทุกขนาดจอ |
| E2E | Chromium อย่างเดียว ข้อมูลร่วมกันจึงรันทีละเทสต์ (workers: 1) |
| Concurrency | write lock ทั้ง store (ตามระบบเดิม) พอสำหรับผู้ใช้ภายในจำนวนน้อย |

## สิ่งที่ยังไม่ได้ทำ

- ทดสอบ LLM กับ Claude API จริง (ต้องมี API key และความยินยอมขององค์กร)
- ตรวจช่องโหว่ของ dependency ฝั่ง Maven ด้วยเครื่องมือภายนอก (เครือข่ายของ environment บล็อก) — ฝั่ง frontend `npm audit --omit=dev` = 0 รายการ; `cross-spawn` แก้แล้ว (override เป็น 7.1.2 เมื่อ 14 ธ.ค. 2569); `npm audit` รวม dev เหลือ `minimatch` ระดับ low (dev-only) รออัปเดตตามกติกา 2 สัปดาห์
- อัปเกรด Spring Boot 4.2.0 / 4.1.3: ออกเมื่อ 19 พ.ย. 2569 ยังไม่ครบ 2 สัปดาห์ตามกติกา จึงคงที่ 4.1.2 (ใช้ได้ตั้งแต่หลัง 3 ธ.ค. 2569 17:56 UTC)
- รวม workflow CAR เดิมกับ CAR Flow (ดูการตัดสินใจข้อ 1)
- MCP server (ตามแนวทางใน architecture.md)
