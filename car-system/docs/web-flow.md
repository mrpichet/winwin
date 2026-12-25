# Flowchart การใช้งานเว็บไซต์ CAR

## ภาพรวมการใช้งาน

```mermaid
flowchart TD
    A([เริ่มต้น]) --> B[เปิดเว็บไซต์ http://localhost:8080]
    B --> C{เลือกฐานข้อมูล CAR}
    C -->|Organization| D1[CAR Organization Database]
    C -->|Project| D2[CAR Project Database]
    C -->|Product & Service| D3[CAR Product & Service Database]

    D1 --> G{เลือกการทำงาน}
    D2 --> G
    D3 --> G

    G -->|เปิดดู / แก้ไข| J[เปิดหน้า CAR Flow]
    G -->|เพิ่ม CAR ใหม่| L["ขั้นตอนที่ 0: Initial CAR (ขอบเขต / Project Data Period / Process / เทคนิคเสริม)"]
    G -->|ลบ CAR| DEL[ยืนยันและลบ CAR]

    L --> M{ข้อมูลขั้นตอนที่ 0 ผ่านหรือไม่}
    M -->|ไม่ผ่าน| N[แสดงข้อผิดพลาดและแก้ไข]
    N --> L
    M -->|ผ่าน| O{Problem Type}
    O -->|Problem Collection| P2["ขั้นตอนที่ 1.1: รวบรวมปัญหา / Import จาก Excel Add-in"]
    O -->|Single Problem| P6["ขั้นตอนที่ 2: วิเคราะห์สาเหตุของปัญหาและนำเสนอวิธีแก้"]

    J --> T[ดำเนินการในขั้นปัจจุบัน — บันทึกอัตโนมัติ Auto-Save ทุกขั้น]
    P2 --> T
    P6 --> T

    T --> EXP[กด Export Excel ส่งออกชีตครบทุกขั้น + AP#XX ได้ทุกเมื่อ]
    T --> V{ตรวจข้อมูลก่อนกด ขั้นตอนต่อไป}
    V -->|ไม่ผ่าน| W[แสดงแบนเนอร์/Toast แจ้งเตือน]
    W --> T
    V -->|ผ่าน| NEXT[Flush Auto-Save ลง SQL Server และไปขั้นตอนต่อไป]
```

## ขั้นตอน CAR Flow (ขั้นตอนที่ 0, 1.1–1.4, 2 และ Action Proposal)

```mermaid
flowchart TD
    S0["ขั้นตอนที่ 0: Initial CAR (FMEA อัตโนมัติ + เลือก PICK Chart / Histogram / Pareto)"] --> S11["ขั้นตอนที่ 1.1: รวบรวมปัญหา (Sticky No. / Drag-Drop / Metric Value / Excel Add-in)"]
    S11 --> S12["ขั้นตอนที่ 1.2: จัดกลุ่มปัญหา (จัดกลุ่มอัตโนมัติตาม Category / อนุญาตให้เหลือยังไม่ได้จัดกลุ่ม)"]
    S12 --> S13["ขั้นตอนที่ 1.3: คำนวณและวิเคราะห์ (FMEA ลำดับแรก + Pareto XX/XX / Histogram / PICK Chart)"]
    S13 --> V4{กรอกคะแนน FMEA S, O, E ครบทุกหมวด?}
    V4 -->|ยังไม่ครบ| S13
    V4 -->|ครบแล้ว| OPT{เลือก 1 ใน 3 เทคนิคเสริมเป็นหลัก?}
    OPT -->|เลือก| S14["ขั้นตอนที่ 1.4: เลือกปัญหาที่จะแก้ (จัดลำดับ Drag & Drop / ระบุเหตุผล)"]
    OPT -->|ไม่เลือก — ข้าม 1.4| S2["ขั้นตอนที่ 2: วิเคราะห์สาเหตุของปัญหาและนำเสนอวิธีแก้ (FMEA อัตโนมัติ + Fishbone / 5 Whys)"]
    S14 --> S2
    S2 --> AP["สร้าง/แก้ไข Action Proposal (AP#01, AP#02, ... แยกหน้า)"]
    AP --> S2
    S2 --> DONE["บันทึกอัตโนมัติ / กดขั้นตอนต่อไป / Export Excel แยกชีตครบทุกขั้น"]
```

รายละเอียดวิธีใช้งานทีละหน้าจอดูที่ [how-to-use-web.md](how-to-use-web.md) และรายละเอียดสูตร/กติกาดูที่ [car-flow.md](car-flow.md)
