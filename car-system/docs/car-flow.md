# CAR Flow: Organization CAR, Project CAR และ Product & Service CAR

CAR Flow คือขั้นตอนวิเคราะห์ปัญหาและหาสาเหตุรากที่จัดเก็บข้อมูลทั้งหมดลงฐานข้อมูล **SQL Server** (Spring Data JPA/Hibernate + Flyway V1–V10) โดยแบ่งรายการออกเป็น 3 ฐานข้อมูลบนหน้าเว็บ ได้แก่ **Organization CAR**, **Project CAR**, และ **Product & Service CAR**

| ฐานข้อมูล | ระดับในระบบ (`level`) | ขอบเขตในขั้นที่ 1 |
|---|---|---|
| **CAR Organization Database** | `ORGANIZATION` | เลือก ≥ 2 โครงการ **หรือ** ระบุเฉพาะช่วงวันที่ `Period` (ดึงปัญหาทุกโครงการในช่วงนั้น, ไม่เกิน 3 ปี) และบังคับโหมด `Problem Collection` |
| **CAR Project Database** | `PROJECT` | เลือก 1 โครงการพอดี; เลือกได้ระหว่าง `Single Problem` หรือ `Problem Collection` |
| **CAR Product & Service Database** | `PROJECT` (`PRODUCT_SERVICE`) | แยกกลุ่มรายการผลิตภัณฑ์และบริการ พร้อมแสดง `CAR Meeting Date` และ `Category` บนหน้ารายการ |

> **หมายเหตุ:** ระบบได้นำหน้าตั้งค่า (`Settings`), เมนูเลือกผู้ใช้ (`ทำงานในนามของ`), และตาราง `car_settings` / `car_user` ออกแล้ว (V8–V9) โดยเก็บรายการโครงการไว้ที่ตาราง **`car_project`** โดยตรง

## ขั้นตอนและการตรวจข้อมูล (Steps 1–6 หลักที่ใช้งานจริง + Steps 7–8)

แต่ละขั้นตรวจข้อมูลทั้งฝั่งหน้าเว็บ (`flowValidation.ts`, `step6Validation.ts`) และฝั่ง backend (`FlowValidator`) โดยข้ามขั้นไม่ได้ (`completedStep ≥ N−1`)

| ขั้น | สิ่งที่ทำ | กติกาหลัก |
|---|---|---|
| 1 ขอบเขตและเทคนิค | ชื่อ CAR, รหัส `CAR-20xx-xxxx`, โครงการ, `Period` (`Date from`–`Date to`), `Process`, และเลือกเทคนิควิเคราะห์หลายรายการพร้อมกัน (`Pareto`, `Hypothesis`, `FMEA`, `Pick Chart`, `Histogram`) | `Date to` ต้องไม่ก่อน `Date from`; Organization CAR ใช้ ≥ 2 โครงการหรือช่วงวันที่; Project CAR ใช้ 1 โครงการพอดี; ถ้าเปลี่ยนขอบเขต ผลขั้นถัดไปจะถูกล้าง |
| 2 ตารางปัญหา | แก้ไข/ลบปัญหา, ลากสลับคอลัมน์, หรือนำเข้าจาก **Excel Add-in** (รองรับสูงสุด 500 แถว / 50 คอลัมน์ พร้อม Auto-Match และ Column Mapping) | ช่องบังคับครบ, รหัสไม่ซ้ำ, โครงการอยู่ในขอบเขต, ความถี่ 0–1,000,000, น้ำหนัก 1–10 (เก็บทศนิยม `DECIMAL(38,18)`), ความถี่รวม > 0 |
| 3 จัดกลุ่มปัญหา | ระบบเสนอ (`ProblemGrouper`: หมวดเดียวกันหรือชื่อคล้ายกันด้วย bigram Jaccard) แล้วผู้ใช้ยืนยัน/ย้าย/สร้างกลุ่มใหม่ | ทุกปัญหาอยู่ในกลุ่มเดียวพอดี, ชื่อหมวดไม่ว่างและไม่ซ้ำ, ไม่มีกลุ่มว่าง |
| 4 คำนวณและวิเคราะห์ | น้ำหนักต่อหมวด → Score = ความถี่ × น้ำหนัก แสดงผลทุกเทคนิคที่เลือก (Pareto, Chi-square, FMEA, Pick Chart, Histogram) | น้ำหนัก 1–10 ทุกหมวด; หากเลือก **FMEA** ต้องกรอกค่า `S`, `O`, `D` (1–10) ครบทุกหมวด (แจ้งเตือน 5 วินาทีหากไม่ครบ); ต้องเลือก **ผลลัพธ์หลัก 1 เทคนิค** ก่อนไปขั้นที่ 5 |
| 5 เลือกปัญหาหลัก | จัดลำดับความสำคัญหมวดปัญหาด้วย Drag & Drop และลบหมวดที่ไม่เลือกออก | เลือกอย่างน้อย 1 หมวด; หากเลือกหลายหมวดหรือต่างจากผลแนะนำต้องระบุเหตุผล |
| 6 วิเคราะห์สาเหตุราก | กรอก `CAR Information` (คำนวณ Man-days อัตโนมัติ) + `CAR Team Member`; เลือกได้หลายวิธีพร้อมกัน (`Fishbone (6M)`, `5 Whys`, `FMEA`); สร้าง `Action Proposal (AP#XX)` ต่อเนื่องกันทุกแท็บ | ตรวจความครบถ้วนของ **ทุกวิธีที่ติ๊กเลือก** ก่อนไปขั้นถัดไป (แสดงจุดเตือนบนแท็บ + แบนเนอร์สรุป + สลับไปแท็บแรกที่ยังไม่ครบ); หากเลือก FMEA ในขั้นที่ 4 ด้วยจะซิงก์ `S, O, D` สองทางและแสดง `Preventive & Mitigation` + `Re-Calculate RPN` |
| 7–8 มาตรการและประสิทธิผล | กำหนดมาตรการแก้ไข (ผู้รับผิดชอบกรอกเป็นข้อความอิสระ) และตรวจประเมินประสิทธิผลก่อน/หลัง | บังคับช่องหลักของมาตรการ, กำหนดเสร็จไม่ย้อนหลัง, ตัวชี้วัดไม่ติดลบ |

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

- ข้อมูล Step 1 / 4 / 6 และ `Action Proposal (AP#XX)` ทั้งหมดถูกซิงก์ลงตารางเชิงสัมพันธ์บน SQL Server อัตโนมัติ (V7–V10): `flow_selected_technique`, `flow_step4_fmea`, `flow_step4_pick_chart`, `flow_team_member`, `flow_selected_rc_method`, `flow_fishbone` (ตารางเดียว), `flow_five_whys_step` (แยกรายหมวด), `flow_rc_summary_detail`, `flow_step6_fmea`, และ `flow_action_proposal`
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
