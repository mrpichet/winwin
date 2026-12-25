# CAR Flow: Organization CAR, Project CAR และ Product & Service CAR

CAR Flow คือขั้นตอนวิเคราะห์ปัญหาและหาสาเหตุรากที่จัดเก็บข้อมูลทั้งหมดลงฐานข้อมูล **SQL Server** (Spring Data JPA/Hibernate + Flyway V1–V16) โดยแบ่งรายการออกเป็น 3 ฐานข้อมูลบนหน้าเว็บ ได้แก่ **Organization CAR**, **Project CAR**, และ **Product & Service CAR** พร้อมป้ายสถานะขั้นตอนตามชื่อภาษาอังกฤษในวงเล็บ (`Initial CAR`, `List Problems`, `Categorize Problems`, `Calculate and Analyze Problems`, `Select Problems`, `Analyze Root Cause & Propose Action Proposals`) และคอลัมน์ `Product` รวมถึงระบบ **Auto-Save** ทุกขั้นตอน

| ฐานข้อมูล | ระดับในระบบ (`level`) | ขอบเขตในขั้นที่ 1 |
|---|---|---|
| **CAR Organization Database** | `ORGANIZATION` | เลือก ≥ 2 โครงการ **หรือ** ระบุเฉพาะช่วงวันที่ `Period` (ดึงปัญหาทุกโครงการในช่วงนั้น, ไม่เกิน 3 ปี) และบังคับโหมด `Problem Collection` |
| **CAR Project Database** | `PROJECT` | เลือก 1 โครงการพอดี; เลือกได้ระหว่าง `Single Problem` หรือ `Problem Collection` |
| **CAR Product & Service Database** | `PROJECT` (`PRODUCT_SERVICE`) | แยกกลุ่มรายการผลิตภัณฑ์และบริการ พร้อมแสดง `CAR Meeting Date` และ `Category` บนหน้ารายการ |

> **หมายเหตุ:** ระบบได้นำหน้าตั้งค่า (`Settings`), เมนูเลือกผู้ใช้ (`ทำงานในนามของ`), และตาราง `car_settings` / `car_user` ออกแล้ว (V8–V9) โดยเก็บรายการโครงการไว้ที่ตาราง **`car_project`** โดยตรง

## ขั้นตอนและการตรวจข้อมูล (Steps 0, 1.1–1.4, 2 + Auto-Save)

แต่ละขั้นรองรับ **Auto-Save** อัตโนมัติ (บันทึกทันทีเมื่อเพิ่ม/ลบ/ลาก/เปลี่ยนตัวเลือก และ debounce 650 ms เมื่อพิมพ์ พร้อม flush ก่อนเปลี่ยนขั้น) และตรวจข้อมูลทั้งฝั่งหน้าเว็บ (`flowValidation.ts`, `step6Validation.ts`) และฝั่ง backend (`FlowValidator`) ปุ่มเดินหน้าทุกขั้นใช้ชื่อเดียวกันว่า **`ขั้นตอนต่อไป`**

| ขั้น | สิ่งที่ทำ | กติกาหลัก |
|---|---|---|
| 0 Initial CAR (`ขั้นตอนที่ 0`) | ชื่อ CAR, รหัส `CAR-20xx-xxxx`, `Product`, โครงการ, `Project Data Period`, `Process`, และเลือกเทคนิคเสริม (`PICK Chart`, `Histogram`, `Pareto`; **`FMEA` เปิดให้อัตโนมัติเสมอ**) | `Date To` ต้องไม่ก่อน `Date From`; Organization CAR ใช้ ≥ 2 โครงการหรือช่วงวันที่; Project CAR ใช้ 1 โครงการพอดี; ถ้าเปลี่ยนขอบเขต ผลขั้นถัดไปจะถูกล้าง |
| 1.1 List Problems (`ขั้นตอนที่ 1.1`) | ตารางปัญหา (คอลัมน์ `No.` ตรึงซ้ายสุด), ลากจัดลำดับแถว/คอลัมน์, `Metric Value` (ทศนิยม 3 ตำแหน่ง), ป้ายไฟล์ต้นทาง, หรือนำเข้า/ส่งออกซ้ำจาก **Excel Add-in** | โครงการอยู่ในขอบเขต, ความถี่ 0–1,000,000, น้ำหนัก 1–10 (ทศนิยม 3 ตำแหน่ง), ล้างข้อความใน `Problem Name` ได้โดยแถวไม่หาย |
| 1.2 Categorize Problems (`ขั้นตอนที่ 1.2`) | จัดกลุ่มอัตโนมัติตาม `Category` ที่ตรงกัน (ซิงก์สองทางกับขั้น 1.1) หรือกดให้ระบบเสนอ (`ProblemGrouper`) และย้าย/สร้างกลุ่มใหม่ได้ | **อนุญาตให้มีปัญหาที่ยังไม่ได้จัดกลุ่ม** และข้ามไปขั้น 1.3 ได้ (ขั้น 1.3 คำนวณเฉพาะปัญหาที่จัดกลุ่มแล้วโดยไม่ลบรายการที่ยังไม่ได้จัดกลุ่ม) |
| 1.3 Calculate and Analyze Problems (`ขั้นตอนที่ 1.3`) | `CAR Information` (ย่อ/ขยายได้: `Approved Date`, `Approved By`, `CAR Detail`), แก้ไข `น้ำหนัก` หรือ `Score` โดยตรง, แสดง **`FMEA` เป็นลำดับแรกเสมอ** ตามด้วย `Pareto` (ปรับ `XX/XX`), `Histogram` (`Metric Value` + Normal curve + tooltip), `PICK Chart` | น้ำหนัก 1–10 ทุกหมวด; **บังคับกรอกคะแนน FMEA (`S`, `O`, `E` 1–10) ครบทุกหมวดก่อนกด `ขั้นตอนต่อไป`**; หากเลือก 1 ใน 3 เทคนิคเสริมเป็นหลัก → ไปขั้น **`1.4`**, หากไม่เลือก → **ข้ามขั้น `1.4` ไปขั้น `2` ทันที** |
| 1.4 Select Problems (`ขั้นตอนที่ 1.4`) | จัดลำดับความสำคัญหมวดปัญหาด้วย Drag & Drop และลบหมวดที่ไม่เลือกด้วยไอคอนถังขยะสีแดง | เลือกอย่างน้อย 1 หมวด; หากเลือกหลายหมวดหรือต่างจากผลแนะนำต้องระบุเหตุผล |
| 2 Analyze Root Cause & Propose Action Proposals (`ขั้นตอนที่ 2`) | `CAR Information` (ย่อ/ขยายได้ + คำนวณ Man-days อัตโนมัติ) + `CAR Team Member`; **`FMEA` เปิดใช้งานให้อัตโนมัติทันที** (ซิงก์ `Process Activity` + `S, O, E` สองทางกับขั้น 1.3) และเลือก **`Fishbone (6M)`** / **`5 Whys`** เพิ่มเติมได้; ลากสลับแถว (Drag & Drop) และสร้าง `Action Proposal (AP#XX)` ต่อเนื่องทุกแท็บ | บันทึกแบบยืดหยุ่นได้แม้ยังกรอกไม่ครบทุกช่องและไม่บังคับสร้าง `AP` ก่อนบันทึก; การลบก้าง Fishbone ที่มีสาเหตุย่อยแสดงกล่องยืนยัน `ConfirmDialog` |
| 7–8 มาตรการและประสิทธิผล (Legacy/ต่อยอด) | กำหนดมาตรการแก้ไขและตรวจประเมินประสิทธิผลก่อน/หลัง | บังคับช่องหลักของมาตรการ, กำหนดเสร็จไม่ย้อนหลัง, ตัวชี้วัดไม่ติดลบ |

### ขั้นที่ 4: Pareto

- Score ของหมวด = ความถี่รวม × น้ำหนัก เรียงจากมากไปน้อย
- ร้อยละสะสมคำนวณจาก Score (`ParetoCalculator` ปัด 2 ตำแหน่ง)
- **Vital few** = หมวดที่ร้อยละสะสม *ก่อนหน้า* ยังไม่ถึง 80% (หมวดที่ทำให้ข้าม 80% นับเป็น vital ด้วย)
- กราฟใช้แกนเดียว 0–100%: แท่ง = ร้อยละของ Score, เส้น = ร้อยละสะสม, เส้นประ = 80%

### ขั้นที่ 4: Hypothesis (Chi-square Goodness-of-Fit)

- H0: ความถี่กระจายสม่ำเสมอทุกหมวด, k = จำนวนหมวด, N = ความถี่รวม
- Expected Eᵢ = N / k, χ² = Σ (Oᵢ − Eᵢ)² / Eᵢ, df = k − 1
- p = Q(df/2, χ²/2) (regularized upper incomplete gamma ใน `ChiSquareTest`)
- Standardized residual rᵢ = (Oᵢ − Eᵢ) / √Eᵢ; มีนัยสำคัญเมื่อ |rᵢ| > z วิกฤตแบบสองทาง (`α = 0.01 → 2.576`, `0.05 → 1.96`, `0.10 → 1.645`)

### ขั้นที่ 6: ตัวสร้างสาเหตุรากและการจัดเก็บ

| ตัวสร้าง | เปิดใช้ | วิธีทำงาน |
|---|---|---|
| `RuleBasedRootCauseGenerator` | ค่าเริ่มต้น | สร้างสาเหตุ 6M / 5 Whys / FMEA แยกตามหมวดปัญหาที่เลือกในขั้นที่ 5 (จำนวนแผนผัง/แถวตรงตามจำนวนหมวดที่เลือก) |
| `LlmRootCauseGenerator` | ปิดไว้ (เปิดด้วย config + ต้องติ๊กยินยอมทุกครั้ง) | เรียก Claude ผ่าน `JdkHttpLlmTransport` ตรวจซ้ำด้วย `RootCauseSchema` และ fallback เป็นกฎเมื่อล้มเหลว |

- ข้อมูล Step 1 / 4 / 6 และ `Action Proposal (AP#XX)` ทั้งหมดถูกซิงก์ลงตารางเชิงสัมพันธ์บน SQL Server อัตโนมัติ (V7–V16): `car_flow` (`product`, `approved_by`, `approved_date`), `flow_problem` (`metric_value`, `source_file_name`, `source_sheet_name`), `flow_selected_technique` (บังคับ `FMEA` ลำดับแรกเสมอ), `flow_step4_fmea` (`process_activity`, `RPN = S × O × E` เกณฑ์ 1–300 / 301–700 / 701–1000), `flow_step4_pick_chart`, `flow_team_member`, `flow_selected_rc_method`, `flow_fishbone` (ตารางเดียว), `flow_five_whys_step` (แยกรายหมวด), `flow_rc_summary_detail`, `flow_step6_fmea` (`process_activity`), และ `flow_action_proposal` (`phase_found`)
- การ **Export Excel** ส่งออกข้อมูลขั้นที่ 1–6 แยกชีตตามขั้น รวมทุกเทคนิคในชีตขั้นที่ 4, แยกชีตแต่ละวิธีในขั้นที่ 6 และแยกชีตแต่ละ `AP#XX`

## Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor U as ผู้ใช้
    participant UI as car-ui (React)
    participant API as FlowController / FlowWorkspaceController
    participant S as CarFlowService
    participant V as FlowValidator
    participant D as Domain (Grouper / Analyzer / ChiSquareTest)
    participant G as RootCauseGenerator
    participant DB as SQL Server (JPA/Hibernate)

    U->>UI: ขั้นที่ 1: ขอบเขต โครงการ Period Process เทคนิค
    UI->>UI: validateScope (บล็อกถ้าไม่ผ่าน)
    UI->>API: POST /api/v1/flows + PUT /flows/{id}/workspace
    API->>S: create(scope)
    S->>V: FlowScope.validate
    S->>DB: ดึง problem_record ในขอบเขต -> บันทึก car_flow
    API-->>UI: 201 FlowDetailResponse

    loop ขั้นที่ 2–6 (PUT/POST /flows/{id}/...)
        U->>UI: กรอก/แก้ไขข้อมูลของขั้น
        UI->>UI: ตรวจฝั่ง UI (Step 4 FMEA / Step 6 Strict Validation)
        UI->>API: คำขอพร้อม version + Auto-sync Workspace
        API->>S: saveXxx(id, version, command)
        S->>DB: findFlow(id) + ตรวจ version (409 ถ้าชนกัน)
        S->>V: reachable(step) และกติกาของขั้น (400 ถ้าไม่ผ่าน)
        alt ขั้นที่ 3 ขอข้อเสนอ
            S->>D: ProblemGrouper.suggest(problems)
        else ขั้นที่ 4 คำนวณ
            S->>D: FlowAnalyzer.analyze (Pareto / Chi-square)
        else ขั้นที่ 6 ให้ระบบสร้าง
            S->>G: generate(request)
        end
        S->>DB: updateFlow (version + 1) + บันทึกตาราง relational
        API-->>UI: 200 FlowDetailResponse
    end
```

## เอกสารที่เกี่ยวข้อง

- คู่มือการใช้งานหน้าเว็บ: [how-to-use-web.md](how-to-use-web.md)
- คู่มือติดตั้งและใช้งาน Excel Add-in: [how-to-use-excel-add-in.md](how-to-use-excel-add-in.md)
- สัญญา REST API: [api.md](api.md#11-car-flow-organization--project-car)
- ER Diagram ฐานข้อมูล: [er-diagram.md](er-diagram.md)
