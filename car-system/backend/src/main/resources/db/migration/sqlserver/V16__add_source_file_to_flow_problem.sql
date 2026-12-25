-- V16: เพิ่มคอลัมน์ source_file_name และ source_sheet_name ในตาราง flow_problem สำหรับระบุไฟล์ Excel ต้นทาง

ALTER TABLE flow_problem
    ADD source_file_name NVARCHAR(255) NULL,
        source_sheet_name NVARCHAR(150) NULL;
