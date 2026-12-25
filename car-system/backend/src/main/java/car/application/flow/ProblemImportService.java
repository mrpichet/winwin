package car.application.flow;

import car.application.flow.FlowViews.FlowDetail;
import car.application.port.SettingsRepository;
import car.application.support.Ids;
import car.domain.error.AccessDeniedException;
import car.domain.error.FieldError;
import car.domain.error.VersionConflictException;
import car.domain.flow.CarFlow;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowValidator;
import car.domain.model.Project;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Shared preview and confirmation path for Web and Excel Add-in imports. */
public class ProblemImportService {
    private static final Pattern PROBLEM_FIELD = Pattern.compile("^problems\\[(\\d+)]\\.(.+)$");

    private final CarFlowService flows;
    private final SettingsRepository settings;

    public ProblemImportService(CarFlowService flows, SettingsRepository settings) {
        this.flows = flows;
        this.settings = settings;
    }

    public Report preview(String flowId, long version, List<Row> rows) {
        return prepare(flowId, version, rows).report();
    }

    public Outcome confirm(String flowId, long version, List<Row> rows) {
        Prepared prepared = prepare(flowId, version, rows);
        if (!prepared.report().readyToImport()) {
            return new Outcome(prepared.report(), null);
        }

        FlowDetail saved = flows.saveProblems(flowId, version,
                new FlowCommands.Problems(prepared.mergedProblems(), prepared.flow().columnOrder()));
        return new Outcome(prepared.report().markImported(), saved);
    }

    private Prepared prepare(String flowId, long version, List<Row> rows) {
        FlowDetail detail = flows.get(flowId);
        if (!detail.canEdit()) {
            throw new AccessDeniedException("คุณไม่มีสิทธิ์แก้ไข CAR นี้");
        }
        CarFlow flow = detail.flow();
        if (flow.version() != version) {
            throw new VersionConflictException(version, flow.version());
        }

        List<RowResult> results = new ArrayList<>();
        List<ParsedRow> parsedRows = new ArrayList<>();
        List<String> globalErrors = new ArrayList<>();
        Set<Integer> rowNumbers = new HashSet<>();
        for (Row row : rows) {
            if (!rowNumbers.add(row.rowNumber())) {
                results.add(new RowResult(row.rowNumber(), RowStatus.INVALID,
                        List.of(new RowIssue("rowNumber", "หมายเลขแถว Excel ซ้ำ"))));
                continue;
            }
            if (row.isBlank()) {
                results.add(new RowResult(row.rowNumber(), RowStatus.SKIPPED, List.of()));
                continue;
            }
            ParsedRow parsed = parse(row, results.size());
            parsedRows.add(parsed);
            results.add(new RowResult(row.rowNumber(),
                    parsed.issues().isEmpty() ? RowStatus.VALID : RowStatus.INVALID, parsed.issues()));
        }

        MergedResult merged = mergeImportedProblems(flow.problems(), parsedRows);
        List<String> knownProjects = settings.load().getProjects().stream()
                .filter(Project::active).map(Project::code).toList();

        List<FieldError> domainErrors = FlowValidator.problems(merged.problems(), flow.columnOrder(), flow.scope(), knownProjects);
        for (FieldError error : domainErrors) {
            Matcher match = PROBLEM_FIELD.matcher(error.field());
            if (match.matches()) {
                int combinedIndex = Integer.parseInt(match.group(1));
                Integer importIndex = merged.combinedIndexToImportIndex().get(combinedIndex);
                if (importIndex != null && importIndex >= 0 && importIndex < parsedRows.size()) {
                    addIssue(results, parsedRows.get(importIndex).source().rowNumber(),
                            mapField(match.group(2)), error.message());
                }
            } else if (error.field().equals("problems")) {
                if (parsedRows.isEmpty()) {
                    globalErrors.add(error.message());
                } else {
                    ParsedRow last = parsedRows.getLast();
                    addIssue(results, last.source().rowNumber(), "frequency", error.message());
                }
            }
        }

        long nonBlankRows = parsedRows.size();
        if (nonBlankRows == 0) {
            globalErrors.add("ไม่พบแถวข้อมูลสำหรับนำเข้า");
        }

        boolean ready = !globalErrors.isEmpty()
                ? false
                : nonBlankRows > 0 && results.stream().noneMatch(r -> r.status() == RowStatus.INVALID);
        Report report = new Report(rows.size(), count(results, RowStatus.VALID),
                count(results, RowStatus.INVALID), count(results, RowStatus.SKIPPED), 0, ready,
                List.copyOf(globalErrors), List.copyOf(results));
        return new Prepared(flow, report, merged.problems());
    }

    /**
     * รวมรายการที่นำเข้ากับรายการเดิมใน Step 2:
     * - หาก Problem Name + Project + Category + Frequency + Weight + Metric Value เหมือนกันทั้งหมด → อัปเดตแถวเดิม (ไม่เพิ่มซ้ำ)
     * - หาก Problem Name + Project + Category เหมือนกัน แต่ Frequency / Weight / Metric Value ต่างกัน → เพิ่มเป็นแถวใหม่
     * - หาก Problem Name + Project + ค่าตัวเลขตรงกัน โดยฝั่งหนึ่ง Category ว่าง → ผสานเข้าแถวเดิม (ป้องกันแถวซ้ำที่ Category ว่าง)
     */
    private static MergedResult mergeImportedProblems(List<FlowProblem> existing, List<ParsedRow> parsedRows) {
        List<FlowProblem> merged = new ArrayList<>(existing);
        Map<Integer, Integer> indexMap = new HashMap<>();
        Set<Integer> matchedExisting = new HashSet<>();
        int existingCount = existing.size();

        for (int i = 0; i < parsedRows.size(); i++) {
            FlowProblem candidate = parsedRows.get(i).problem();
            int matchIdx = findDuplicateMatch(merged, existingCount, matchedExisting, candidate);
            if (matchIdx >= 0) {
                matchedExisting.add(matchIdx);
                FlowProblem prev = merged.get(matchIdx);
                String bestCategory = candidate.category() != null && !candidate.category().isBlank()
                        ? candidate.category()
                        : prev.category();
                String bestDescription = candidate.description() != null ? candidate.description() : prev.description();
                BigDecimal bestMetric = candidate.metricValue() != null ? candidate.metricValue() : prev.metricValue();
                String bestSourceFile = candidate.sourceFileName() != null && !candidate.sourceFileName().isBlank()
                        ? candidate.sourceFileName() : prev.sourceFileName();
                String bestSourceSheet = candidate.sourceSheetName() != null && !candidate.sourceSheetName().isBlank()
                        ? candidate.sourceSheetName() : prev.sourceSheetName();
                FlowProblem updated = new FlowProblem(
                        prev.id(),
                        !candidate.name().isBlank() ? candidate.name() : prev.name(),
                        bestCategory,
                        prev.projectCode(),
                        prev.projectId(),
                        bestDescription,
                        candidate.frequency(),
                        candidate.weight(),
                        bestMetric,
                        bestSourceFile,
                        bestSourceSheet
                );
                merged.set(matchIdx, updated);
                indexMap.put(matchIdx, i);
            } else {
                indexMap.put(merged.size(), i);
                merged.add(candidate);
            }
        }
        return new MergedResult(List.copyOf(merged), indexMap);
    }

    private static int findDuplicateMatch(
            List<FlowProblem> list,
            int existingCount,
            Set<Integer> matchedExisting,
            FlowProblem candidate
    ) {
        if (candidate.name() == null || candidate.name().isBlank()) return -1;
        String candName = normKey(candidate.name());
        String candProj = normKey(candidate.projectCode());
        String candCat = normKey(candidate.category());

        // Tier 1: เหมือนกันทั้ง Problem Name + Project + Category + Frequency + Weight + Metric Value → ถือว่าซ้ำ (อัปเดตแถวเดิม)
        for (int i = 0; i < existingCount; i++) {
            if (matchedExisting.contains(i)) continue;
            FlowProblem row = list.get(i);
            if (normKey(row.name()).equals(candName)
                    && normKey(row.projectCode()).equals(candProj)
                    && normKey(row.category()).equals(candCat)
                    && sameNumbers(row, candidate)) {
                return i;
            }
        }

        // Tier 2: Problem Name + Project + ค่าตัวเลขตรงกัน โดยฝั่งหนึ่ง Category ว่าง → ผสานเข้าแถวเดิม (ป้องกันแถวซ้ำที่ Category ว่าง)
        boolean candCatBlank = candCat.isEmpty();
        for (int i = 0; i < existingCount; i++) {
            if (matchedExisting.contains(i)) continue;
            FlowProblem row = list.get(i);
            if (!normKey(row.name()).equals(candName)
                    || !normKey(row.projectCode()).equals(candProj)
                    || !sameNumbers(row, candidate)) {
                continue;
            }
            boolean rowCatBlank = normKey(row.category()).isEmpty();
            if (rowCatBlank != candCatBlank) {
                return i;
            }
        }
        return -1;
    }

    private static boolean sameNumbers(FlowProblem a, FlowProblem b) {
        return a.frequency() == b.frequency()
                && sameDecimal(a.weight(), b.weight())
                && sameDecimal(a.metricValue(), b.metricValue());
    }

    private static boolean sameDecimal(BigDecimal a, BigDecimal b) {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        return a.compareTo(b) == 0;
    }

    private static String normKey(String value) {
        return value == null ? "" : value.trim().toLowerCase();
    }

    private static ParsedRow parse(Row row, int resultIndex) {
        List<RowIssue> issues = new ArrayList<>();
        String name = trimToNull(row.problemName());
        if (name == null) {
            issues.add(new RowIssue("problemName", "กรุณากรอกชื่อปัญหา"));
        }
        String category = trimToNull(row.category());
        String description = trimToNull(row.description());
        String projectId = trimToNull(row.projectId());
        int frequency = parseFrequency(row.frequency(), issues);
        BigDecimal weight = parseWeight(row.weight(), issues);
        if (weight == null) {
            weight = BigDecimal.ONE;
        }
        BigDecimal metricValue = parseMetricValue(row.metricValue());
        FlowProblem problem = new FlowProblem(Ids.next("P-IMPORT"), name == null ? "" : name, category, projectId, projectId,
                description, frequency, weight, metricValue,
                trimToNull(row.sourceFileName()), trimToNull(row.sourceSheetName()));
        return new ParsedRow(row, problem, List.copyOf(issues), resultIndex);
    }

    private static BigDecimal parseMetricValue(String value) {
        String text = trimToNull(value);
        if (text == null) return null;
        try {
            return new BigDecimal(text.replace(",", "")).setScale(3, RoundingMode.HALF_UP);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private static int parseFrequency(String value, List<RowIssue> issues) {
        try {
            String text = trimToNull(value);
            if (text == null) {
                throw new NumberFormatException();
            }
            return new BigDecimal(text).intValueExact();
        } catch (NumberFormatException | ArithmeticException ex) {
            issues.add(new RowIssue("frequency", "ความถี่ต้องเป็นจำนวนเต็ม"));
            return 0;
        }
    }

    private static BigDecimal parseWeight(String value, List<RowIssue> issues) {
        try {
            String text = trimToNull(value);
            if (text == null) {
                throw new NumberFormatException();
            }
            return new BigDecimal(text);
        } catch (NumberFormatException ex) {
            issues.add(new RowIssue("weight", "น้ำหนักต้องเป็นตัวเลข"));
            return null;
        }
    }

    private static void addIssue(List<RowResult> results, int rowNumber, String field, String message) {
        for (int i = 0; i < results.size(); i++) {
            RowResult result = results.get(i);
            if (result.rowNumber() == rowNumber && result.status() != RowStatus.SKIPPED) {
                List<RowIssue> issues = new ArrayList<>(result.issues());
                if (issues.stream().noneMatch(issue -> issue.field().equals(field) && issue.message().equals(message))) {
                    issues.add(new RowIssue(field, message));
                }
                results.set(i, new RowResult(rowNumber, RowStatus.INVALID, List.copyOf(issues)));
                return;
            }
        }
    }

    private static String mapField(String field) {
        return switch (field) {
            case "name" -> "problemName";
            case "projectCode" -> "projectId";
            default -> field;
        };
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static int count(List<RowResult> rows, RowStatus status) {
        return (int) rows.stream().filter(row -> row.status() == status).count();
    }

    private record ParsedRow(Row source, FlowProblem problem, List<RowIssue> issues, int resultIndex) {
    }

    private record MergedResult(List<FlowProblem> problems, Map<Integer, Integer> combinedIndexToImportIndex) {
    }

    private record Prepared(CarFlow flow, Report report, List<FlowProblem> mergedProblems) {
    }

    public record Row(int rowNumber, String problemName, String category, String description,
                      String frequency, String weight, String projectId, String metricValue,
                      String sourceFileName, String sourceSheetName) {
        public Row(int rowNumber, String problemName, String category, String description,
                   String frequency, String weight, String projectId, String metricValue) {
            this(rowNumber, problemName, category, description, frequency, weight, projectId, metricValue, null, null);
        }

        public Row(int rowNumber, String problemName, String category, String description,
                   String frequency, String weight, String projectId) {
            this(rowNumber, problemName, category, description, frequency, weight, projectId, null, null, null);
        }

        public boolean isBlank() {
            return trimToNull(problemName) == null && trimToNull(category) == null
                    && trimToNull(description) == null && trimToNull(frequency) == null
                    && trimToNull(weight) == null && trimToNull(projectId) == null
                    && trimToNull(metricValue) == null;
        }
    }

    public record RowIssue(String field, String message) {
    }

    public enum RowStatus {
        VALID, INVALID, SKIPPED, IMPORTED
    }

    public record RowResult(int rowNumber, RowStatus status, List<RowIssue> issues) {
    }

    public record Report(int totalRows, int validRows, int failedRows, int skippedRows, int importedRows,
                         boolean readyToImport, List<String> globalErrors, List<RowResult> rows) {
        Report markImported() {
            return new Report(totalRows, 0, 0, skippedRows, validRows, false, List.of(),
                    rows.stream().map(row -> row.status() == RowStatus.VALID
                            ? new RowResult(row.rowNumber(), RowStatus.IMPORTED, List.of()) : row).toList());
        }
    }

    public record Outcome(Report report, FlowDetail flow) {
    }
}
