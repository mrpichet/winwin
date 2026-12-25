-- V11: เพิ่มคอลัมน์ product ในตาราง car_flow สำหรับรองรับการเก็บชื่อผลิตภัณฑ์ (Product)
-- ของ CAR และรองรับการนำเข้าข้อมูลจากไฟล์ Excel เดิมทั้ง 3 ชีต

ALTER TABLE car_flow ADD product NVARCHAR(100) NULL;
