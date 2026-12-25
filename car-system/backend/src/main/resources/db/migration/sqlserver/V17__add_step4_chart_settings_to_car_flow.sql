-- V17: เพิ่มคอลัมน์เก็บค่าตั้งกราฟ Pareto (XX/XX) และ Histogram (Bin Width / Min / Max) ในตาราง car_flow

ALTER TABLE car_flow
    ADD pareto_threshold INT NULL,
        histogram_bin_width DECIMAL(18, 3) NULL,
        histogram_bin_min DECIMAL(18, 3) NULL,
        histogram_bin_max DECIMAL(18, 3) NULL;
