-- V14: เพิ่มคอลัมน์ process_activity ในตาราง FMEA ขั้นที่ 4 (flow_step4_fmea) และขั้นที่ 6 (flow_step6_fmea)

ALTER TABLE flow_step4_fmea
    ADD process_activity NVARCHAR(500) NULL;

ALTER TABLE flow_step6_fmea
    ADD process_activity NVARCHAR(500) NULL;
