package com.example.car.domain.model;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * การตั้งค่าและข้อมูลอ้างอิงของระบบ (ผู้ใช้, ทีม, กระบวนการ, วิธีวิเคราะห์, ODC, จำนวนวันแจ้งเตือน ฯลฯ).
 */
public final class Settings {

    /** เวอร์ชันสำหรับ optimistic concurrency */
    private long version;
    /** รายชื่อผู้ใช้ */
    private List<User> users = new ArrayList<>();
    /** ทีม */
    private List<String> teams = new ArrayList<>();
    /** กระบวนการ */
    private List<String> processes = new ArrayList<>();
    /** คำอธิบายระดับคะแนน 1–5 */
    private List<ScoreLevel> scoreLevels = new ArrayList<>();
    /** เทมเพลตตัวชี้วัด */
    private List<MetricTemplate> metricTemplates = new ArrayList<>();
    /** รายการวิธีวิเคราะห์ */
    private List<AnalysisMethod> analysisMethods = new ArrayList<>();
    /** ชุดค่า ODC */
    private OdcOptions odcOptions;
    /** โครงการ */
    private List<Project> projects = new ArrayList<>();
    /** Organizational Focus */
    private List<OrganizationalFocus> organizationalFocus = new ArrayList<>();
    /** ประเภทข้อมูล (Problem | Defect) */
    private List<String> dataTypes = new ArrayList<>(List.of("Problem", "Defect"));
    /** จำนวนวันแจ้งเตือนล่วงหน้า (ค่าเริ่มต้น) */
    private int alertDaysDefault = 7;
    /** จำนวนวันแจ้งเตือนแยกตาม priority */
    private Map<Priority, Integer> alertDaysByPriority = new EnumMap<>(Priority.class);
    /** ช่วงติดตามหลังปิด (วัน) */
    private int followUpDaysDefault = 60;
    /** จำนวนวันที่ถือว่า On Hold ค้างนาน */
    private int longHoldDays = 30;
    /** รูปแบบปีที่แสดง */
    private YearFormat yearFormat = YearFormat.BE;
    /** รูปแบบ CAR Code เช่น CAR-{YYYY}-{NNNN} */
    private String carCodePattern = "CAR-{YYYY}-{NNNN}";
    /** Severity ที่ถือว่าสูง (ไฮไลต์แม้ RPN ไม่สูง) */
    private int fmeaHighSeverity = 9;
    /** RPN ที่ถือว่าสูง */
    private int fmeaRpnThreshold = 100;
    /** ขนาดตัวอย่างที่ต่ำกว่านี้ให้เตือน */
    private int minSampleSizeWarning = 30;

    /**
     * สร้างอ็อบเจกต์ว่าง (ใช้โดยตัวแปลง JSON และโค้ดที่สร้างทีละฟิลด์).
     */
    public Settings() {
        // Step 1: ไม่มีการกำหนดค่าเพิ่มเติม ค่าเริ่มต้นกำหนดที่ตัวฟิลด์แล้ว
    }

    /**
     * อ่านค่า: เวอร์ชันสำหรับ optimistic concurrency
     *
     * @return เวอร์ชันสำหรับ optimistic concurrency
     */
    public long getVersion() {
        return version;
    }

    /**
     * กำหนดค่า: เวอร์ชันสำหรับ optimistic concurrency
     *
     * @param version เวอร์ชันสำหรับ optimistic concurrency
     */
    public void setVersion(long version) {
        this.version = version;
    }

    /**
     * อ่านค่า: รายชื่อผู้ใช้
     *
     * @return รายชื่อผู้ใช้
     */
    public List<User> getUsers() {
        return users;
    }

    /**
     * กำหนดค่า: รายชื่อผู้ใช้
     *
     * @param users รายชื่อผู้ใช้
     */
    public void setUsers(List<User> users) {
        this.users = users == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(users);
    }

    /**
     * อ่านค่า: ทีม
     *
     * @return ทีม
     */
    public List<String> getTeams() {
        return teams;
    }

    /**
     * กำหนดค่า: ทีม
     *
     * @param teams ทีม
     */
    public void setTeams(List<String> teams) {
        this.teams = teams == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(teams);
    }

    /**
     * อ่านค่า: กระบวนการ
     *
     * @return กระบวนการ
     */
    public List<String> getProcesses() {
        return processes;
    }

    /**
     * กำหนดค่า: กระบวนการ
     *
     * @param processes กระบวนการ
     */
    public void setProcesses(List<String> processes) {
        this.processes = processes == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(processes);
    }

    /**
     * อ่านค่า: คำอธิบายระดับคะแนน 1–5
     *
     * @return คำอธิบายระดับคะแนน 1–5
     */
    public List<ScoreLevel> getScoreLevels() {
        return scoreLevels;
    }

    /**
     * กำหนดค่า: คำอธิบายระดับคะแนน 1–5
     *
     * @param scoreLevels คำอธิบายระดับคะแนน 1–5
     */
    public void setScoreLevels(List<ScoreLevel> scoreLevels) {
        this.scoreLevels = scoreLevels == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(scoreLevels);
    }

    /**
     * อ่านค่า: เทมเพลตตัวชี้วัด
     *
     * @return เทมเพลตตัวชี้วัด
     */
    public List<MetricTemplate> getMetricTemplates() {
        return metricTemplates;
    }

    /**
     * กำหนดค่า: เทมเพลตตัวชี้วัด
     *
     * @param metricTemplates เทมเพลตตัวชี้วัด
     */
    public void setMetricTemplates(List<MetricTemplate> metricTemplates) {
        this.metricTemplates = metricTemplates == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(metricTemplates);
    }

    /**
     * อ่านค่า: รายการวิธีวิเคราะห์
     *
     * @return รายการวิธีวิเคราะห์
     */
    public List<AnalysisMethod> getAnalysisMethods() {
        return analysisMethods;
    }

    /**
     * กำหนดค่า: รายการวิธีวิเคราะห์
     *
     * @param analysisMethods รายการวิธีวิเคราะห์
     */
    public void setAnalysisMethods(List<AnalysisMethod> analysisMethods) {
        this.analysisMethods = analysisMethods == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(analysisMethods);
    }

    /**
     * อ่านค่า: ชุดค่า ODC
     *
     * @return ชุดค่า ODC
     */
    public OdcOptions getOdcOptions() {
        return odcOptions;
    }

    /**
     * กำหนดค่า: ชุดค่า ODC
     *
     * @param odcOptions ชุดค่า ODC
     */
    public void setOdcOptions(OdcOptions odcOptions) {
        this.odcOptions = odcOptions;
    }

    /**
     * อ่านค่า: โครงการ
     *
     * @return โครงการ
     */
    public List<Project> getProjects() {
        return projects;
    }

    /**
     * กำหนดค่า: โครงการ
     *
     * @param projects โครงการ
     */
    public void setProjects(List<Project> projects) {
        this.projects = projects == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(projects);
    }

    /**
     * อ่านค่า: Organizational Focus
     *
     * @return Organizational Focus
     */
    public List<OrganizationalFocus> getOrganizationalFocus() {
        return organizationalFocus;
    }

    /**
     * กำหนดค่า: Organizational Focus
     *
     * @param organizationalFocus Organizational Focus
     */
    public void setOrganizationalFocus(List<OrganizationalFocus> organizationalFocus) {
        this.organizationalFocus = organizationalFocus == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(organizationalFocus);
    }

    /**
     * อ่านค่า: ประเภทข้อมูล (Problem | Defect)
     *
     * @return ประเภทข้อมูล (Problem | Defect)
     */
    public List<String> getDataTypes() {
        return dataTypes;
    }

    /**
     * กำหนดค่า: ประเภทข้อมูล (Problem | Defect)
     *
     * @param dataTypes ประเภทข้อมูล (Problem | Defect)
     */
    public void setDataTypes(List<String> dataTypes) {
        this.dataTypes = dataTypes == null ? new java.util.ArrayList<>() : new java.util.ArrayList<>(dataTypes);
    }

    /**
     * อ่านค่า: จำนวนวันแจ้งเตือนล่วงหน้า (ค่าเริ่มต้น)
     *
     * @return จำนวนวันแจ้งเตือนล่วงหน้า (ค่าเริ่มต้น)
     */
    public int getAlertDaysDefault() {
        return alertDaysDefault;
    }

    /**
     * กำหนดค่า: จำนวนวันแจ้งเตือนล่วงหน้า (ค่าเริ่มต้น)
     *
     * @param alertDaysDefault จำนวนวันแจ้งเตือนล่วงหน้า (ค่าเริ่มต้น)
     */
    public void setAlertDaysDefault(int alertDaysDefault) {
        this.alertDaysDefault = alertDaysDefault;
    }

    /**
     * อ่านค่า: จำนวนวันแจ้งเตือนแยกตาม priority
     *
     * @return จำนวนวันแจ้งเตือนแยกตาม priority
     */
    public Map<Priority, Integer> getAlertDaysByPriority() {
        return alertDaysByPriority;
    }

    /**
     * กำหนดค่า: จำนวนวันแจ้งเตือนแยกตาม priority
     *
     * @param alertDaysByPriority จำนวนวันแจ้งเตือนแยกตาม priority
     */
    public void setAlertDaysByPriority(Map<Priority, Integer> alertDaysByPriority) {
        this.alertDaysByPriority = alertDaysByPriority;
    }

    /**
     * อ่านค่า: ช่วงติดตามหลังปิด (วัน)
     *
     * @return ช่วงติดตามหลังปิด (วัน)
     */
    public int getFollowUpDaysDefault() {
        return followUpDaysDefault;
    }

    /**
     * กำหนดค่า: ช่วงติดตามหลังปิด (วัน)
     *
     * @param followUpDaysDefault ช่วงติดตามหลังปิด (วัน)
     */
    public void setFollowUpDaysDefault(int followUpDaysDefault) {
        this.followUpDaysDefault = followUpDaysDefault;
    }

    /**
     * อ่านค่า: จำนวนวันที่ถือว่า On Hold ค้างนาน
     *
     * @return จำนวนวันที่ถือว่า On Hold ค้างนาน
     */
    public int getLongHoldDays() {
        return longHoldDays;
    }

    /**
     * กำหนดค่า: จำนวนวันที่ถือว่า On Hold ค้างนาน
     *
     * @param longHoldDays จำนวนวันที่ถือว่า On Hold ค้างนาน
     */
    public void setLongHoldDays(int longHoldDays) {
        this.longHoldDays = longHoldDays;
    }

    /**
     * อ่านค่า: รูปแบบปีที่แสดง
     *
     * @return รูปแบบปีที่แสดง
     */
    public YearFormat getYearFormat() {
        return yearFormat;
    }

    /**
     * กำหนดค่า: รูปแบบปีที่แสดง
     *
     * @param yearFormat รูปแบบปีที่แสดง
     */
    public void setYearFormat(YearFormat yearFormat) {
        this.yearFormat = yearFormat;
    }

    /**
     * อ่านค่า: รูปแบบ CAR Code เช่น CAR-{YYYY}-{NNNN}
     *
     * @return รูปแบบ CAR Code เช่น CAR-{YYYY}-{NNNN}
     */
    public String getCarCodePattern() {
        return carCodePattern;
    }

    /**
     * กำหนดค่า: รูปแบบ CAR Code เช่น CAR-{YYYY}-{NNNN}
     *
     * @param carCodePattern รูปแบบ CAR Code เช่น CAR-{YYYY}-{NNNN}
     */
    public void setCarCodePattern(String carCodePattern) {
        this.carCodePattern = carCodePattern;
    }

    /**
     * อ่านค่า: Severity ที่ถือว่าสูง (ไฮไลต์แม้ RPN ไม่สูง)
     *
     * @return Severity ที่ถือว่าสูง (ไฮไลต์แม้ RPN ไม่สูง)
     */
    public int getFmeaHighSeverity() {
        return fmeaHighSeverity;
    }

    /**
     * กำหนดค่า: Severity ที่ถือว่าสูง (ไฮไลต์แม้ RPN ไม่สูง)
     *
     * @param fmeaHighSeverity Severity ที่ถือว่าสูง (ไฮไลต์แม้ RPN ไม่สูง)
     */
    public void setFmeaHighSeverity(int fmeaHighSeverity) {
        this.fmeaHighSeverity = fmeaHighSeverity;
    }

    /**
     * อ่านค่า: RPN ที่ถือว่าสูง
     *
     * @return RPN ที่ถือว่าสูง
     */
    public int getFmeaRpnThreshold() {
        return fmeaRpnThreshold;
    }

    /**
     * กำหนดค่า: RPN ที่ถือว่าสูง
     *
     * @param fmeaRpnThreshold RPN ที่ถือว่าสูง
     */
    public void setFmeaRpnThreshold(int fmeaRpnThreshold) {
        this.fmeaRpnThreshold = fmeaRpnThreshold;
    }

    /**
     * อ่านค่า: ขนาดตัวอย่างที่ต่ำกว่านี้ให้เตือน
     *
     * @return ขนาดตัวอย่างที่ต่ำกว่านี้ให้เตือน
     */
    public int getMinSampleSizeWarning() {
        return minSampleSizeWarning;
    }

    /**
     * กำหนดค่า: ขนาดตัวอย่างที่ต่ำกว่านี้ให้เตือน
     *
     * @param minSampleSizeWarning ขนาดตัวอย่างที่ต่ำกว่านี้ให้เตือน
     */
    public void setMinSampleSizeWarning(int minSampleSizeWarning) {
        this.minSampleSizeWarning = minSampleSizeWarning;
    }

}
