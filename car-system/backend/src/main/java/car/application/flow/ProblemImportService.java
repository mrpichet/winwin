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
import car.domain.model.Settings;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Shared preview and confirmation path for Web and Excel Add-in imports. */
@Service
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

        List<FlowProblem> allProblems = new ArrayList<>(prepared.flow().problems());
        allProblems.addAll(prepared.importedProblems());
        FlowDetail saved = flows.saveProblems(flowId, version,
                new FlowCommands.Problems(allProblems, prepared.flow().columnOrder()));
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

        List<FlowProblem> candidates = parsedRows.stream().map(ParsedRow::problem).toList();
        List<FlowProblem> combined = new ArrayList<>(flow.problems());
        combined.addAll(candidates);
        List<String> knownProjects = settings.load().getProjects().stream()
                .filter(Project::active).map(Project::code).toList();

        for (int i = 0; i < parsedRows.size(); i++) {
            ParsedRow parsed = parsedRows.get(i);
            List<RowIssue> issues = new ArrayList<>(parsed.issues());
            List<FlowProblem> validPrevious = parsedRows.subList(0, i).stream()
                    .filter(previous -> previous.issues().isEmpty()).map(ParsedRow::problem).toList();
            if (parsed.issues().isEmpty() && isDuplicate(parsed.problem(), flow.problems(), validPrevious)) {
                issues.add(new RowIssue("problemName", "ข้อมูลซ้ำกับรายการเดิมหรือแถวอื่นในไฟล์"));
            }
            if (!issues.isEmpty()) {
                results.set(parsed.resultIndex(), new RowResult(parsed.source().rowNumber(), RowStatus.INVALID,
                        List.copyOf(issues)));
            }
        }

        List<FieldError> domainErrors = FlowValidator.problems(combined, flow.columnOrder(), flow.scope(), knownProjects);
        for (FieldError error : domainErrors) {
            Matcher match = PROBLEM_FIELD.matcher(error.field());
            if (match.matches()) {
                int combinedIndex = Integer.parseInt(match.group(1));
                int importIndex = combinedIndex - flow.problems().size();
                if (importIndex >= 0 && importIndex < parsedRows.size()) {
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
        List<FlowProblem> imported = parsedRows.stream().map(ParsedRow::problem).toList();
        return new Prepared(flow, report, imported);
    }

    private static ParsedRow parse(Row row, int resultIndex) {
        List<RowIssue> issues = new ArrayList<>();
        String name = trimToNull(row.problemName());
        String category = trimToNull(row.category());
        String description = trimToNull(row.description());
        String projectId = trimToNull(row.projectId());
        int frequency = parseFrequency(row.frequency(), issues);
        BigDecimal weight = parseWeight(row.weight(), issues);
        if (weight == null) {
            weight = BigDecimal.ONE;
        }
        FlowProblem problem = new FlowProblem(Ids.next("P-IMPORT"), name, category, projectId, projectId,
                description, frequency, weight);
        return new ParsedRow(row, problem, List.copyOf(issues), resultIndex);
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

    private static boolean isDuplicate(FlowProblem problem, List<FlowProblem> existing, List<FlowProblem> imported) {
        DuplicateKey key = DuplicateKey.of(problem);
        return existing.stream().anyMatch(p -> DuplicateKey.of(p).equals(key))
                || imported.stream().anyMatch(p -> DuplicateKey.of(p).equals(key));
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

    private record Prepared(CarFlow flow, Report report, List<FlowProblem> importedProblems) {
    }

    private record DuplicateKey(String name, String category, String description, String projectCode,
                                int frequency, BigDecimal weight) {
        static DuplicateKey of(FlowProblem problem) {
            return new DuplicateKey(problem.name(), problem.category(), problem.description(), problem.projectCode(),
                    problem.frequency(), problem.weight() == null ? null : problem.weight().stripTrailingZeros());
        }
    }

    public record Row(int rowNumber, String problemName, String category, String description,
                      String frequency, String weight, String projectId) {
        public boolean isBlank() {
            return trimToNull(problemName) == null && trimToNull(category) == null
                    && trimToNull(description) == null && trimToNull(frequency) == null
                    && trimToNull(weight) == null && trimToNull(projectId) == null;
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
