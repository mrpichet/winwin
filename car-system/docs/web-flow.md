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
    G -->|เพิ่ม CAR ใหม่| L[ขั้นที่ 1: กำหนดขอบเขต โครงการ Period Process และเทคนิค]
    G -->|ลบ CAR| DEL[ยืนยันและลบ CAR]

    L --> M{ข้อมูลขั้นที่ 1 ผ่านหรือไม่}
    M -->|ไม่ผ่าน| N[แสดงข้อผิดพลาดและแก้ไข]
    N --> L
    M -->|ผ่าน| O{Problem Type}
    O -->|Problem Collection| P2[ขั้นที่ 2: ตารางปัญหา / Import จาก Excel Add-in]
    O -->|Single Problem| P6[ไปขั้นวิเคราะห์สาเหตุราก]

    J --> T[ดำเนินการในขั้นปัจจุบัน]
    P2 --> T
    P6 --> T

    T --> EXP[กด Export Excel ส่งออกชีตขั้น 1-6 + AP#XX ได้ทุกเมื่อ]
    T --> V{ตรวจข้อมูลฝั่ง UI และ Backend ผ่านหรือไม่}
    V -->|ไม่ผ่าน| W[แสดงแบนเนอร์/Toast แจ้งเตือน และสลับไปแท็บที่ยังไม่ครบ]
    W --> T
    V -->|ผ่าน| NEXT[บันทึกลง SQL Server และไปขั้นถัดไป]
```

## ขั้นตอน CAR Flow (ขั้นที่ 1–6 และ Action Proposal)

```mermaid
flowchart TD
    S1["1. ขอบเขตและเทคนิค (โครงการ / Period / Process / เทคนิคหลายตัว)"] --> S2["2. ตารางปัญหา (แก้ไข / นำเข้าผ่าน Excel Add-in)"]
    S2 --> S3["3. จัดกลุ่มปัญหา (ระบบช่วยจัดกลุ่ม / ย้ายกลุ่ม)"]
    S3 --> S4["4. คำนวณและวิเคราะห์ (Pareto / Chi-square / FMEA / Pick Chart / Histogram)"]
    S4 --> V4{เลือกเทคนิคหลัก 1 ตัว และกรอก FMEA S/O/D ครบ?}
    V4 -->|ไม่ครบ| S4
    V4 -->|ครบ| S5["5. เลือกปัญหาหลัก (จัดลำดับ Drag & Drop / ระบุเหตุผล)"]
    S5 --> S6["6. วิเคราะห์สาเหตุราก (CAR Info + Fishbone / 5 Whys / FMEA)"]
    S6 --> AP["สร้าง/แก้ไข Action Proposal (AP#01, AP#02, ... แยกหน้า)"]
    AP --> S6
    S6 --> V6{ทุกวิธีที่เลือกในขั้นที่ 6 กรอกครบถ้วน?}
    V6 -->|ไม่ครบ| S6
    V6 -->|ครบ| DONE["บันทึกและพร้อมไปขั้นถัดไป / Export Excel แยกชีตครบทุกขั้น"]
```

รายละเอียดวิธีใช้งานทีละหน้าจอดูที่ [how-to-use-web.md](how-to-use-web.md) และรายละเอียดสูตร/กติกาดูที่ [car-flow.md](car-flow.md)
