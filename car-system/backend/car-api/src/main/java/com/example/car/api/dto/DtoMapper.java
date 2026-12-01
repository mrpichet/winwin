package com.example.car.api.dto;

import com.example.car.application.query.Views;
import com.example.car.application.support.MutationResult;
import com.example.car.domain.model.AnalysisRound;
import com.example.car.domain.model.Car;
import com.example.car.domain.model.Cause;
import com.example.car.domain.model.CorrectiveAction;
import com.example.car.domain.model.Settings;

import java.util.EnumMap;
import java.util.List;

/**
 * แปลง entity/view ของชั้น application เป็น DTO ของ API.
 */
public final class DtoMapper {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private DtoMapper() {
    }

    /**
     * แปลง CAR.
     *
     * @param c CAR
     * @return CarDto
     */
    public static Responses.CarDto toDto(Car c) {
        // Step 1: แปลงรอบวิเคราะห์ทั้งหมด
        List<Responses.RoundDto> rounds = c.getRounds().stream().map(DtoMapper::toDto).toList();
        // Step 2: คัดลอกฟิลด์ระดับ CAR
        return new Responses.CarDto(c.getId(), c.getCarCode(), c.getCarName(), c.getCarLevel(), c.getProjectCode(),
                c.getProjectName(), c.getCarOwnerId(), c.getReporterId(), c.getTeam(), c.getProcess(),
                c.getPriority(), c.getPriorityScore(), c.getStatus(), c.getPreviousStatus(), c.getHold(),
                c.isRecurring(), List.copyOf(c.getRelatedCarIds()), c.getCreatedAt(), c.getUpdatedAt(),
                c.getSubmittedAt(), c.getClosedAt(), c.getFollowUpDays(), c.getRejectReason(), c.getVersion(),
                c.getProblemCollection(), List.copyOf(c.getMetrics()), List.copyOf(c.getEvidence()),
                c.getRounds().isEmpty() ? 0 : c.currentRound().getNumber(), rounds,
                List.copyOf(c.getRecurrenceChecks()), List.copyOf(c.getStatusHistory()),
                List.copyOf(c.getReopenHistory()), c.getLessonsLearned(), List.copyOf(c.getCostItems()));
    }

    /**
     * แปลงรอบวิเคราะห์.
     *
     * @param r รอบ
     * @return RoundDto
     */
    public static Responses.RoundDto toDto(AnalysisRound r) {
        // Step 1: แปลงสาเหตุและมาตรการ แล้วคัดลอกรายการอื่น
        return new Responses.RoundDto(r.getNumber(), r.getOpenedAt(), r.getOpenReason(),
                List.copyOf(r.getProblemCandidates()), List.copyOf(r.getSelectionHistory()),
                r.getCauses().stream().map(DtoMapper::toDto).toList(), List.copyOf(r.getAnalyses()),
                r.getActions().stream().map(DtoMapper::toDto).toList(), r.isClosed(), r.getCloseReason());
    }

    /**
     * แปลงสาเหตุ.
     *
     * @param c สาเหตุ
     * @return CauseDto
     */
    public static Responses.CauseDto toDto(Cause c) {
        // Step 1: คัดลอกฟิลด์
        return new Responses.CauseDto(c.getId(), c.getDescription(), c.getCategory(), c.getAnalystId(),
                List.copyOf(c.getMethodIds()), List.copyOf(c.getEvidence()), List.copyOf(c.getAnalysisIds()),
                c.getConfidence(), c.getConfidenceRationale(), c.getStatus(), c.getRequestedAt(),
                c.getConfirmedBy(), c.getConfirmedAt(), c.getReviewComment(), List.copyOf(c.getApprovalWarnings()));
    }

    /**
     * แปลงมาตรการ.
     *
     * @param a มาตรการ
     * @return ActionDto
     */
    public static Responses.ActionDto toDto(CorrectiveAction a) {
        // Step 1: คัดลอกฟิลด์
        return new Responses.ActionDto(a.getId(), a.getCauseId(), a.getTitle(), a.getDescription(), a.getOwnerId(),
                a.getDueDate(), a.getStatus(), a.getKpi(), a.isStandardize(), a.getCreatedAt(), a.getApprovedBy(),
                a.getApprovedAt(), a.getStartedAt(), a.getCompletedAt(), List.copyOf(a.getChecks()));
    }

    /**
     * แปลงรายละเอียด CAR.
     *
     * @param v        view จาก query service
     * @param warnings คำเตือนจากการแก้ไข (อาจว่าง)
     * @return CarDetailResponse
     */
    public static Responses.CarDetailResponse toDto(Views.CarDetailView v, List<String> warnings) {
        // Step 1: แปลง CAR และคัดลอกค่าคำนวณ
        return new Responses.CarDetailResponse(toDto(v.car()), v.pareto(), v.analyses(), v.transitions(),
                v.alerts(), v.cost(), v.selectionWarnings(), v.draftSummary(), v.causeChecks(),
                v.candidatesEditable(), v.withinFollowUp(), v.followUpEnd(),
                warnings == null ? List.of() : warnings);
    }

    /**
     * แปลงหลักฐาน workflow.
     *
     * @param w view
     * @return WorkflowEvidenceResponse
     */
    public static Responses.WorkflowEvidenceResponse toDto(Views.WorkflowEvidence w) {
        // Step 1: แปลง CAR และคัดลอกส่วนอื่น
        return new Responses.WorkflowEvidenceResponse(toDto(w.car()), w.approvals(), w.methodsUsed(), w.audit(),
                w.userNames());
    }

    /**
     * แปลงการตั้งค่า.
     *
     * @param s การตั้งค่า
     * @return SettingsDto
     */
    public static Responses.SettingsDto toDto(Settings s) {
        // Step 1: คัดลอกฟิลด์
        return new Responses.SettingsDto(s.getVersion(), List.copyOf(s.getUsers()), List.copyOf(s.getTeams()),
                List.copyOf(s.getProcesses()), List.copyOf(s.getScoreLevels()), List.copyOf(s.getMetricTemplates()),
                List.copyOf(s.getAnalysisMethods()), s.getOdcOptions(), List.copyOf(s.getProjects()),
                List.copyOf(s.getOrganizationalFocus()), List.copyOf(s.getDataTypes()), s.getAlertDaysDefault(),
                s.getAlertDaysByPriority(), s.getFollowUpDaysDefault(), s.getLongHoldDays(), s.getYearFormat(),
                s.getCarCodePattern(), s.getFmeaHighSeverity(), s.getFmeaRpnThreshold(),
                s.getMinSampleSizeWarning());
    }

    /**
     * นำค่าจากคำขอแก้ไขการตั้งค่าไปใส่ในสำเนา (ฟิลด์ที่เป็น null คงค่าเดิม).
     *
     * @param b คำขอ
     * @param s สำเนาการตั้งค่า
     * @return การตั้งค่าที่แก้แล้ว
     */
    public static Settings apply(Requests.SettingsBody b, Settings s) {
        // Step 1: รายการอ้างอิง
        if (b.teams() != null) {
            s.setTeams(new java.util.ArrayList<>(b.teams()));
        }
        if (b.processes() != null) {
            s.setProcesses(new java.util.ArrayList<>(b.processes()));
        }
        if (b.scoreLevels() != null) {
            s.setScoreLevels(new java.util.ArrayList<>(b.scoreLevels()));
        }
        if (b.metricTemplates() != null) {
            s.setMetricTemplates(new java.util.ArrayList<>(b.metricTemplates()));
        }
        if (b.odcOptions() != null) {
            s.setOdcOptions(b.odcOptions());
        }
        if (b.dataTypes() != null) {
            s.setDataTypes(new java.util.ArrayList<>(b.dataTypes()));
        }
        // Step 2: ค่าตัวเลข/นโยบาย
        if (b.alertDaysDefault() != null) {
            s.setAlertDaysDefault(b.alertDaysDefault());
        }
        if (b.alertDaysByPriority() != null) {
            s.setAlertDaysByPriority(b.alertDaysByPriority().isEmpty()
                    ? new EnumMap<>(com.example.car.domain.model.Priority.class)
                    : new EnumMap<>(b.alertDaysByPriority()));
        }
        if (b.followUpDaysDefault() != null) {
            s.setFollowUpDaysDefault(b.followUpDaysDefault());
        }
        if (b.longHoldDays() != null) {
            s.setLongHoldDays(b.longHoldDays());
        }
        if (b.yearFormat() != null) {
            s.setYearFormat(b.yearFormat());
        }
        if (b.carCodePattern() != null) {
            s.setCarCodePattern(b.carCodePattern());
        }
        if (b.fmeaHighSeverity() != null) {
            s.setFmeaHighSeverity(b.fmeaHighSeverity());
        }
        if (b.fmeaRpnThreshold() != null) {
            s.setFmeaRpnThreshold(b.fmeaRpnThreshold());
        }
        if (b.minSampleSizeWarning() != null) {
            s.setMinSampleSizeWarning(b.minSampleSizeWarning());
        }
        return s;
    }

    /**
     * ดึงคำเตือนจากผลการแก้ไข.
     *
     * @param r ผลการแก้ไข
     * @return คำเตือน
     */
    public static List<String> warnings(MutationResult r) {
        // Step 1: คืนรายการว่างถ้าไม่มี
        return r.warnings() == null ? List.of() : r.warnings();
    }
}
