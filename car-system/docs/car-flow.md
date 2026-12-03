# CAR Flow: Organization CAR และ Project CAR (9 ขั้น)

CAR Flow คือขั้นตอนวิเคราะห์ปัญหาแบบใหม่ ใช้กับ CAR สองระดับ หลังขั้นที่ 1 ทั้งสองระดับใช้ logic ชุดเดียวกันทุกขั้น

| ระดับ | ขอบเขตในขั้นที่ 1 | ใครแก้ไขได้ | ใครดูได้ |
|---|---|---|---|
| **Organization CAR** | เลือก ≥ 2 โครงการ **หรือ** ช่วงวันที่ (ทุกโครงการ, ไม่เกิน 3 ปี) | EPG, ผู้ดูแลระบบ | EPG, ผู้ดูแลระบบ, ผู้ทบทวน, ผู้วิเคราะห์, PM |
| **Project CAR** | 1 โครงการพอดี | สมาชิกโครงการที่เป็นผู้วิเคราะห์/PM/ผู้รายงาน (และ EPG/ผู้ดูแลระบบ) | สมาชิกโครงการ (และ EPG/ผู้ดูแลระบบ) |

สิทธิ์ตรวจที่ backend (`FlowAccessPolicy`) ทุกคำขอ ถ้าไม่มีสิทธิ์จะได้ 403 `code = forbidden` ส่วนสมาชิกโครงการกำหนดที่หน้า **ตั้งค่า → ผู้ใช้ → โครงการที่เป็นสมาชิก**

CAR Flow แยกจาก workflow CAR เดิม (`/cars`, สถานะ DRAFT → CLOSED) ซึ่งยังทำงานเหมือนเดิมทุกอย่าง ดูเหตุผลใน [code-quality-report.md](code-quality-report.md#การตัดสินใจหลัก)

## ขั้นตอนและการตรวจข้อมูล

แต่ละขั้นตรวจข้อมูลสองชั้น ชั้นแรกคือหน้าเว็บ (`flowValidation.ts`) ซึ่งไม่ให้กดไปขั้นถัดไปถ้าข้อมูลยังไม่ครบ ชั้นที่สองคือ backend (`FlowValidator`) ซึ่งตรวจซ้ำเสมอ ทั้งสองชั้นใช้กติกาเดียวกัน และข้ามขั้นไม่ได้: ขั้นที่ N บันทึกได้เมื่อผ่านขั้น N−1 แล้ว (`completedStep ≥ N−1`)

| ขั้น | สิ่งที่ทำ | กติกาหลัก |
|---|---|---|
| 1 ขอบเขตและเทคนิค | ชื่อ ระดับ ขอบเขต เทคนิค (Pareto / Hypothesis) | ตามตารางข้างบน; ระบบดึงปัญหาในขอบเขตจาก `problemRecords` มาเป็นตารางขั้นที่ 2; ถ้าเปลี่ยนขอบเขต การจัดกลุ่มและผลขั้นถัดไปจะถูกล้าง |
| 2 ตารางปัญหา | แก้ไข เพิ่ม ลบปัญหา (รหัส ชื่อ หมวด โครงการ รายละเอียด ความถี่ น้ำหนัก) และลากสลับคอลัมน์ | ช่องบังคับครบ, รหัสไม่ซ้ำ, โครงการต้องอยู่ในขอบเขต, ความถี่ 0–1,000,000, น้ำหนัก 1–10, ความถี่รวม > 0; ลำดับคอลัมน์ถูกบันทึกกับ CAR |
| 3 จัดกลุ่ม | ระบบเสนอ (`ProblemGrouper`: หมวดเดียวกัน หรือชื่อคล้ายกันด้วย bigram Jaccard) แล้วผู้ใช้ยืนยันหรือแก้ไข; ย้ายทีละรายการหรือเลือกทั้งหมด; ตั้งชื่อหมวด | ทุกปัญหาอยู่ในกลุ่มเดียว, ชื่อหมวดไม่ว่างและไม่ซ้ำ, ไม่มีกลุ่มว่าง; ความถี่ของหมวด = ผลรวมความถี่ของปัญหาในกลุ่ม (ระบบคำนวณ) |
| 4 คำนวณ | น้ำหนักต่อหมวด → Score = ความถี่ × น้ำหนัก เรียงมากไปน้อย แล้ววิเคราะห์ตามเทคนิค | น้ำหนัก 1–10 ทุกหมวด, alpha ∈ {0.01, 0.05, 0.10} (ค่าเริ่มต้น 0.05) |
| 5 เลือกปัญหา | ตามผลวิเคราะห์ หรือเลือกหมวดอื่น | เลือกต่างจากผล → ต้องระบุเหตุผล |
| 6 สาเหตุราก | Fishbone (6M) / 5 Whys / FMEA ระบบสร้างให้ แก้ไขได้ทุกช่อง และกด Reset กลับค่าที่ระบบสร้างได้ | ต้องมีอย่างน้อย 1 รายการ, ช่องหลักของวิธีนั้นไม่ว่าง, FMEA S/O/D เป็นจำนวนเต็ม 1–10 (RPN = S×O×D) |
| 7 ยืนยันสาเหตุ | เลือกสาเหตุที่ยืนยันแล้วระบุประเภท | ต้องมีทั้ง Occurrence และ Escape/Detection อย่างน้อยอย่างละ 1 |
| 8 มาตรการ | หลายมาตรการ (ชื่อ รายละเอียด ผู้รับผิดชอบ กำหนดเสร็จ สาเหตุที่แก้) + Action Proposal Summary | ทุกช่องบังคับ, ผู้รับผิดชอบต้องเป็นผู้ใช้ที่ใช้งานอยู่, กำหนดเสร็จไม่ย้อนหลัง, ต้องติ๊กยืนยันชุดมาตรการ |
| 9 ประสิทธิผล | ตัวชี้วัดก่อน/หลัง (ทิศทางที่ดี), วันที่ตรวจ, สรุป → กราฟก่อน/หลัง | ค่าไม่ติดลบ, วันที่ตรวจไม่อยู่ในอนาคต; "ได้ผล" เมื่อทุกตัวชี้วัดดีขึ้น |

### ขั้นที่ 4: Pareto

- Score ของหมวด = ความถี่รวม × น้ำหนัก เรียงจากมากไปน้อย
- ร้อยละสะสมคำนวณจาก Score (ใช้ `ParetoCalculator` เดิม ปัด 2 ตำแหน่ง)
- **Vital few** = หมวดที่ร้อยละสะสม *ก่อนหน้า* ยังไม่ถึง 80% (หมวดที่ทำให้ข้าม 80% นับเป็น vital ด้วย)
- กราฟใช้แกนเดียว 0–100%: แท่ง = ร้อยละของ Score, เส้น = ร้อยละสะสม, เส้นประ = 80%, แท่ง vital few เป็นสีหลักพร้อมป้าย "★ Vital"
- ผลแนะนำ: หมวดแรกของ vital few (Score สูงสุด)

### ขั้นที่ 4: Hypothesis (chi-square goodness-of-fit)

- H0: ความถี่กระจายสม่ำเสมอทุกหมวด, k = จำนวนหมวด, N = ความถี่รวม
- Expected Eᵢ = N / k, χ² = Σ (Oᵢ − Eᵢ)² / Eᵢ, df = k − 1
- p = Q(df/2, χ²/2) (regularized upper incomplete gamma; เขียนด้วย Java ล้วนใน `ChiSquareTest`)
- Standardized residual rᵢ = (Oᵢ − Eᵢ) / √Eᵢ; มีนัยสำคัญเมื่อ |rᵢ| > z วิกฤตแบบสองทาง (alpha 0.01 → 2.576, 0.05 → 1.96, 0.10 → 1.645)
- คำเตือน: k < 2 หรือ N = 0 → ทดสอบไม่ได้; Eᵢ < 5 → ผลอาจไม่น่าเชื่อถือ
- ใช้ **ความถี่เท่านั้น** น้ำหนักใช้จัดอันดับ Score สำหรับเลือกในขั้นที่ 5
- ผลแนะนำ: ถ้าปฏิเสธ H0 → หมวดที่ Score สูงสุดในกลุ่มที่ residual เป็นบวกและมีนัยสำคัญ; ถ้าไม่ปฏิเสธ → หมวดที่ Score สูงสุด
- ทดสอบใน `ChiSquareTestTest` กับค่าวิกฤตจากตาราง chi-square, ตัวอย่างลูกเต๋า 120 ครั้ง (χ² = 1.6, df = 5, p ≈ 0.9012), สูตรปิดของ df = 2 (p = e^(−χ²/2)) และเทียบกับ Apache Commons Math (ต่างกันไม่เกิน 1e-10)

### ขั้นที่ 6: ตัวสร้างสาเหตุราก (RootCauseGenerator)

| ตัวสร้าง | เปิดใช้ | วิธีทำงาน |
|---|---|---|
| `RuleBasedRootCauseGenerator` | ค่าเริ่มต้น | ใช้สาเหตุที่ยืนยันแล้วในอดีตของหมวดที่ชื่อคล้ายกัน (CAR Flow ที่ผ่านขั้นที่ 7 และสาเหตุที่ยืนยันของ CAR เดิม) เรียงตามความถี่ แล้วเติมด้วยแม่แบบ: 6M ตามคำสำคัญของหมวด / ห่วงโซ่ 5 Whys / FMEA พร้อม RPN |
| `LlmRootCauseGenerator` | ปิดไว้ (เปิดด้วย config + ต้องติ๊กยินยอมทุกครั้ง) | เรียก Claude ผ่าน `JdkHttpLlmTransport` (JDK HttpClient), ขอผลแบบ JSON schema แล้วตรวจซ้ำด้วย `RootCauseSchema` ชุดเดียวกับข้อมูลผู้ใช้; ส่งเฉพาะชื่อหมวดและชื่อปัญหา (รายละเอียดส่งเมื่อเปิด `send-problem-details` เท่านั้น); ข้อมูลปัญหาถูกครอบใน `<problem_data>` และ system prompt กำหนดให้ถือเป็นข้อมูลเท่านั้น (กัน prompt injection); มี timeout, ลองใหม่เฉพาะข้อผิดพลาดชั่วคราว และถ้าล้มเหลวจะใช้ตัวสร้างแบบกฎแทนพร้อมหมายเหตุ |

ที่มาของแต่ละรายการเก็บแยก: `SYSTEM_RULE`, `SYSTEM_LLM`, `USER_EDITED`, `USER_ADDED` โดย backend เป็นผู้กำหนด (`RootCauseMerger` เทียบกับค่าที่ระบบสร้าง) ไม่เชื่อค่าที่ client ส่งมา ค่าที่ระบบสร้าง (`system`) กับค่าปัจจุบัน (`current`) เก็บแยกกัน Reset จึงคืนค่าเดิมได้เสมอ

## Sequence diagram

```mermaid
sequenceDiagram
    autonumber
    actor U as ผู้ใช้
    participant UI as car-ui (React)
    participant API as FlowController
    participant S as CarFlowService
    participant P as FlowAccessPolicy
    participant V as FlowValidator
    participant D as Domain (Grouper / Analyzer / ChiSquareTest)
    participant G as RootCauseGenerator
    participant R as InMemoryCarRepository (+ JSON snapshot)

    U->>UI: ขั้นที่ 1: ระดับ ขอบเขต เทคนิค
    UI->>UI: validateScope (บล็อกถ้าไม่ผ่าน)
    UI->>API: POST /api/v1/flows (+ X-XSRF-TOKEN)
    API->>S: create(scope)
    S->>P: canEdit(actor, scope)?
    S->>V: scope / FlowScope.validate
    S->>R: problemRecords ในขอบเขต → insertFlow
    API-->>UI: 201 FlowDetailResponse (problems)

    loop ขั้นที่ 2–9 (PUT/POST /flows/{id}/...)
        U->>UI: กรอก/แก้ไขข้อมูลของขั้น
        UI->>UI: ตรวจฝั่ง UI (ปุ่มถัดไปถูกบล็อกถ้าไม่ผ่าน)
        UI->>API: คำขอพร้อม version
        API->>S: saveXxx(id, version, command)
        S->>R: findFlow(id)
        S->>P: canEdit? (ไม่ผ่าน → 403)
        S->>S: version ตรง? (ไม่ตรง → 409 currentVersion)
        S->>V: reachable(step) และกติกาของขั้น (ไม่ผ่าน → 400 errors[])
        alt ขั้นที่ 3 ขอข้อเสนอ
            S->>D: ProblemGrouper.suggest(problems)
        else ขั้นที่ 4
            S->>D: FlowAnalyzer.analyze (Pareto หรือ chi-square)
        else ขั้นที่ 6 ให้ระบบสร้าง
            S->>G: generate(request) (LLM เมื่อเปิดและยินยอม, ล้มเหลว → กฎ)
        end
        S->>R: updateFlow (version + 1, เขียน snapshot แบบ atomic) + audit log
        API-->>UI: 200 FlowDetailResponse (analysis, proposal, canEdit)
    end
```

## API

ดู [api.md ส่วนที่ 11](api.md#11-car-flow-organization--project-car)
