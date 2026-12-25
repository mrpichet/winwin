-- V13: เพิ่มคอลัมน์ approved_by ในตาราง car_flow สำหรับเก็บชื่อผู้อนุมัติ (Approved by) ในส่วน CAR Information

ALTER TABLE car_flow ADD approved_by NVARCHAR(150) NULL;
