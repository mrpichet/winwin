-- V15: เพิ่มคอลัมน์ approved_date ในตาราง car_flow สำหรับเก็บวันที่อนุมัติ (Approved Date)

ALTER TABLE car_flow
    ADD approved_date DATE NULL;
