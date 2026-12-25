-- V12: เพิ่มคอลัมน์ metric_value ในตาราง flow_problem สำหรับเก็บค่า Metric Value (ทศนิยมสูงสุด 3 ตำแหน่ง)

ALTER TABLE flow_problem ADD metric_value DECIMAL(18, 3) NULL;
