# คู่มือการติดตั้งและใช้งาน CAR Excel Add-in (สำหรับผู้ที่เพิ่ง Clone โปรเจกต์)

คู่มือนี้สรุปขั้นตอนตั้งแต่เริ่มต้นหลัง `git clone` เพื่อให้สามารถเปิดและใช้งาน **CAR Excel Add-in** ร่วมกับระบบ CAR ที่รันด้วย Docker บน Windows ได้ครบทุกขั้นตอน

> ขั้นตอนติดตั้ง Certificate และผูก `manifest.xml` ทำ **แค่ครั้งเดียวต่อเครื่อง** หลังจากตั้งค่าเสร็จแล้ว ครั้งถัดไปแค่เปิด Docker ไว้ก็สามารถเปิด Excel ใช้งาน Add-in ได้ทันที

---

## สิ่งที่ต้องมี (Prerequisites)

- **Docker Desktop** (เปิดใช้งานอยู่)
- **Microsoft Excel** (เวอร์ชัน Desktop บน Windows)
- โค้ดโปรเจกต์ `car-system` ที่ clone มาแล้ว

---

## ขั้นที่ 1: สร้างไฟล์ `.env` และรัน Docker

1. เข้าไปที่โฟลเดอร์ `car-system`
2. สร้างไฟล์ `.env` (หากยังไม่มี) และกำหนดรหัสผ่านของ SQL Server (ต้องมีตัวพิมพ์ใหญ่ พิมพ์เล็ก ตัวเลข และอักขระพิเศษอย่างน้อย 8 ตัว):
   ```env
   MSSQL_SA_PASSWORD=YourStrongPassword@2026
   ```
3. รันคำสั่งสร้างและสตาร์ททุก container (`sqlserver`, `app`, `excel-add-in`):
   ```powershell
   cd car-system
   docker compose up --build -d
   ```
4. ตรวจสอบว่าทุก container ทำงานปกติ:
   ```powershell
   docker compose ps
   ```
   - CAR Web จะอยู่ที่ `http://localhost:8080`
   - Excel Add-in server จะอยู่ที่ `https://localhost:3001`

> **หมายเหตุ:** หลีกเลี่ยงการใช้ `docker compose down -v` หากไม่ต้องการล้างข้อมูล เพราะคำสั่ง `-v` จะลบทั้งฐานข้อมูล (`car-sqlserver-data`) และใบรับรอง SSL ของ Add-in (`car-excel-addin-certs`) ทำให้ต้องติดตั้ง Certificate ใหม่

---

## ขั้นที่ 2: ติดตั้ง SSL Certificate ลง Windows (ทำครั้งเดียว)

container `excel-add-in` สร้าง Self-Signed Certificate ขึ้นมาใช้งานเองบน `https://localhost:3001` ซึ่ง Windows และ Excel (WebView2) จะบล็อกไม่ให้โหลดหน้า Add-in จนกว่าจะติดตั้ง Certificate นี้ลงใน **Trusted Root Certification Authorities**

เลือกใช้คำสั่งตามหน้าต่าง Terminal ที่เปิดอยู่:

### แบบ A: PowerShell (แนะนำ)
```powershell
curl.exe -k https://localhost:3001/dev-cert.pem -o "$env:TEMP\car-addin-cert.crt"
Import-Certificate -FilePath "$env:TEMP\car-addin-cert.crt" -CertStoreLocation Cert:\CurrentUser\Root
```

### แบบ B: Command Prompt (`cmd`)
```cmd
curl.exe -k https://localhost:3001/dev-cert.pem -o "%TEMP%\car-addin-cert.crt"
certutil -user -addstore Root "%TEMP%\car-addin-cert.crt"
```

เมื่อมีหน้าต่าง **Security Warning** เด้งขึ้นมา ให้กด **Yes** เพื่อยืนยัน

### ตรวจสอบว่า Certificate ใช้งานได้แล้ว
เปิดเบราว์เซอร์ (Edge หรือ Chrome) ไปที่:
```text
https://localhost:3001/taskpane.html
```
หากเปิดขึ้นหน้า **CAR Excel Import** โดย**ไม่ขึ้นคำเตือน SSL สีแดง** (`Your connection is not private`) แสดงว่าผ่านเรียบร้อยครับ

---

## ขั้นที่ 3: เพิ่ม `manifest.xml` เข้า Microsoft Excel (ทำครั้งเดียว)

Docker ทำหน้าที่รันเว็บเซิร์ฟเวอร์ของ Add-in เท่านั้น ไม่สามารถลงทะเบียน Add-in เข้าไปใน Excel ให้อัตโนมัติได้ จึงต้องผูกไฟล์ `manifest.xml` ผ่าน **Trusted Add-in Catalog** ดังนี้:

### 3.1 สร้างโฟลเดอร์แชร์ (Shared Folder)
1. สร้างโฟลเดอร์ใหม่บนเครื่อง เช่น `C:\excel-addin-manifest`
2. คัดลอกไฟล์ `excel-add-in\My Office Add-in\manifest.xml` จากในโปรเจกต์ไปวางในโฟลเดอร์นั้น
3. คลิกขวาที่โฟลเดอร์ `C:\excel-addin-manifest` → **Properties** → แท็บ **Sharing** → กด **Share...**
4. เลือกชื่อผู้ใช้ของตัวเอง → กด **Share** → กด **Done**  
   *(จะได้ Network Path เช่น `\\<ชื่อเครื่อง>\excel-addin-manifest` หรือใช้ `\\localhost\excel-addin-manifest` ได้)*

### 3.2 ผูกโฟลเดอร์เข้ากับ Excel
1. เปิด **Microsoft Excel**
2. ไปที่ **File → Options → Trust Center → Trust Center Settings...**
3. เลือกเมนู **Trusted Add-in Catalogs**
4. ในช่อง **Catalog Url** ใส่ path จากข้อ 3.1 (เช่น `\\localhost\excel-addin-manifest`)
5. กดปุ่ม **Add catalog**
6. ติ๊กถูกช่อง **Show in Menu** ด้านขวา
7. กด **OK** ทุกหน้าต่าง แล้ว **ปิดและเปิด Excel ใหม่ทั้งหมด**

### 3.3 เปิดใช้งาน Add-in ใน Excel
1. เปิด Excel ไปที่แท็บ **Home → Add-ins → More Add-ins** *(หรือแท็บ Insert → My Add-ins)*
2. เลือกแท็บ **Shared Folder**
3. คลิกเลือก **My Office Add-in** → กด **Add**
4. ปุ่ม **Show Task Pane** จะปรากฏที่แถบ **Home**

---

## ขั้นที่ 4: วิธีใช้งาน CAR Excel Add-in

### 4.1 รูปแบบตารางใน Worksheet ที่รองรับ
Add-in จะอ่านข้อมูลจาก **Active Worksheet** โดยรองรับสูงสุด **500 แถวข้อมูล** และ **50 คอลัมน์** — **สามารถมีคอลัมน์อื่นปนอยู่ได้และไม่บังคับลำดับคอลัมน์** ระบบจะจับคู่หัวคอลัมน์ให้อัตโนมัติ (Auto-Match ทั้งภาษาอังกฤษและภาษาไทย) ข้ามคอลัมน์อื่นที่ไม่ได้ใช้ให้ และเปิดให้เลือกจับคู่คอลัมน์เองได้ในส่วน **Column Mapping**

ตัวอย่างคอลัมน์หลักที่ระบบใช้ (รองรับทั้ง `.xlsx`, `.csv`, `.xls`, `.xlsm` และรองรับ **Merged Cells** ในหน่วยความจำโดยไม่แก้ไขแผ่นงานต้นฉบับ):

| Problem Name | Category | Description | Frequency | Weight | Metric Value | Project ID |
|---|---|---|---|---|---|---|
| Requirement ไม่ชัดเจน | Requirement | รายละเอียดไม่ครบ | 5 | 2.500 | 0.750 | PRJ-ALPHA |

ข้อกำหนดของแต่ละคอลัมน์:
- **`Problem Name`** *(จำเป็น)*: ชื่อปัญหา
- **`Category`**: หมวดหมู่ปัญหา *(หากผสานเซลล์แนวตั้งหลายแถว Add-in จะคัดลอกค่าบนซ้ายลงทุกแถวในหน่วยความจำให้อัตโนมัติ)*
- **`Description`**: รายละเอียดเพิ่มเติม
- **`Frequency`** *(จำเป็น)*: ความถี่ (ต้องเป็นจำนวนเต็ม)
- **`Weight`** *(จำเป็น)*: น้ำหนักคะแนน — **หากมีทศนิยมเกิน 15 หลัก ให้ตั้ง Format เซลล์เป็น `Text`** เพื่อไม่ให้ Excel ปัดเศษ
- **`Metric Value`** *(ไม่บังคับ)*: ค่าตัวชี้วัดตัวเลข ปัดทศนิยมสูงสุด **3 ตำแหน่ง** (ใช้สำหรับสร้างกราฟ Histogram ในหน้าคำนวณวิเคราะห์)
- **`Project ID`**: รหัสโครงการที่ active และอยู่ในขอบเขตของ CAR นั้น (เช่น `PRJ-ALPHA`)
- **คอลัมน์อื่น ๆ** (เช่น `ID`, `Date`, `Remark`, `Module`): ระบบจะข้ามให้อัตโนมัติโดยไม่แจ้ง error และแสดงรายชื่อคอลัมน์ที่ข้ามไว้ให้ตรวจสอบ

### 4.2 ขั้นตอนการส่งข้อมูลเข้าหน้ารวบรวมปัญหา (Step 2) และการส่งออกซ้ำ (Re-export)
1. เปิดไฟล์ Excel (`.xlsx` หรือ `.csv`) ที่มีตารางปัญหา แล้วคลิกให้อยู่บน Worksheet ที่ต้องการส่ง
2. กดปุ่ม **Show Task Pane** ที่แท็บ **Home**
3. เลือก **CAR** ปลายทางที่ต้องการนำเข้าข้อมูล
4. กดปุ่ม **Send to CAR** เพื่อ **Preview & Validate** แถวทั้งหมดจาก Worksheet (ระบบอ่านชื่อไฟล์ `sourceFileName` และชื่อชีต `sourceSheetName` ให้อัตโนมัติ)
5. ตรวจสอบผลการตรวจข้อมูล เลือกแถวที่ต้องการ แล้วกด **Confirm Import** เพื่อบันทึกลงหน้า **รวบรวมปัญหา** ของ CAR นั้น
6. **การส่งออกซ้ำ (Re-export):** สามารถแก้ไขข้อมูลใน Excel แล้วกด **Re-export to CAR** หรือ **Send to CAR** ซ้ำได้ไม่จำกัดโดยไม่ติดล็อกปุ่ม:
   - หาก `Problem Name + Project + Category + Frequency + Weight + Metric Value` เหมือนเดิมทั้งหมด → อัปเดตทับแถวเดิม (ไม่สร้างแถวซ้ำ)
   - หาก `Frequency`, `Weight`, หรือ `Metric Value` เปลี่ยนไป → เพิ่มเป็นแถวใหม่ต่อท้าย
   - เมื่อสลับกลับไปหน้าเว็บเบราว์เซอร์ ระบบจะรีเฟรชข้อมูลเวอร์ชันล่าสุดให้อัตโนมัติพร้อมแสดงป้ายชื่อไฟล์ต้นทาง (เช่น `CAR_Data_2026.xlsx (Sheet1)`)

---

## การใช้งานครั้งถัดไป

หลังจากตั้งค่าครบทุกขั้นแล้ว ครั้งถัดไปที่ต้องการใช้งาน:
1. ตรวจสอบว่า Docker Desktop เปิดอยู่ และ container รันอยู่ (หากหยุดอยู่ให้รัน `docker compose up -d`)
2. เปิด Excel และกดปุ่ม **Show Task Pane** ใช้งานได้ทันที ไม่ต้องลง Certificate หรือเพิ่ม `manifest.xml` ซ้ำ

---

## การแก้ปัญหาที่พบบ่อย (Troubleshooting)

| อาการที่พบ | สาเหตุและวิธีแก้ไข |
|---|---|
| เปิด Task Pane แล้วจอดำ / โหลดไม่ขึ้น / Error SSL | Certificate ยังไม่ถูก Trust หรือเพิ่งรัน `docker compose down -v` ทำให้ cert ถูกสร้างใหม่ → ทำ **ขั้นที่ 2** ซ้ำแล้วปิด–เปิด Excel ใหม่ |
| รัน `Import-Certificate` แล้วขึ้น `'Import-Certificate' is not recognized` | รันใน Command Prompt (`cmd`) แทน PowerShell → เปลี่ยนไปใช้คำสั่ง **แบบ B (cmd)** ในขั้นที่ 2 หรือเปิดหน้าต่าง PowerShell แทน |
| ไม่เห็น Add-in ในแท็บ Shared Folder ของ Excel | ตรวจสอบว่าแชร์โฟลเดอร์แล้ว ใส่ path ถูกต้องใน Trusted Add-in Catalogs ติ๊ก **Show in Menu** และ **ปิด–เปิด Excel ใหม่ทั้งหมด** |
| เปิดหน้า Add-in ได้ แต่โหลดรายชื่อ Actor / CAR ไม่ได้ (Error 502 / Network Error) | container `app` หรือ `sqlserver` ยังไม่พร้อม → ตรวจด้วย `docker compose ps` และดู log ด้วย `docker compose logs --tail 50 app excel-add-in` |
| กดส่งข้อมูลแล้วขึ้น Error เรื่องคอลัมน์ | ตรวจสอบส่วน **Column Mapping** ใน Task Pane เพื่อจับคู่คอลัมน์ที่จำเป็น (`Problem Name`, `Frequency`, `Weight`) ด้วยตนเองหากชื่อหัวคอลัมน์ไม่ตรงกับคำที่ระบบรู้จักอัตโนมัติ |
