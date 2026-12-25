package car.application.flow;

import car.domain.flow.CarFlow;
import car.domain.flow.FlowProblem;
import car.domain.flow.FlowScope;
import car.domain.flow.ScopeMode;
import car.domain.flow.Technique;
import car.domain.model.CarLevel;
import car.domain.model.Project;
import car.domain.model.Settings;
import car.application.port.SettingsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProblemImportServiceTest {
    private CarFlowService flows;
    private ProblemImportService imports;
    private FlowViews.FlowDetail detail;

    @BeforeEach
    void setUp() {
        flows = mock(CarFlowService.class);
        SettingsRepository settingsRepository = mock(SettingsRepository.class);
        Settings settings = new Settings();
        settings.setProjects(List.of(new Project("PRJ-A", "Project A", true)));
        when(settingsRepository.load()).thenReturn(settings);

        OffsetDateTime now = OffsetDateTime.parse("2026-01-01T00:00:00Z");
        CarFlow flow = new CarFlow("flow-1", "FLOW-1", "Import test",
                new FlowScope(CarLevel.PROJECT, ScopeMode.PROJECTS, List.of("PRJ-A"), null, null),
                Technique.PARETO, 0.05, List.of(), CarFlow.DEFAULT_COLUMNS, List.of(), Map.of(), null, null,
                List.of(), List.of(), false, null, 1, 4, "user-1", now, now);
        detail = new FlowViews.FlowDetail(flow, null, null, true, false);
        when(flows.get("flow-1")).thenReturn(detail);
        when(flows.saveProblems(eq("flow-1"), eq(4L), any())).thenReturn(detail);
        imports = new ProblemImportService(flows, settingsRepository);
    }

    @Test
    void confirmsValidRowsWithGeneratedIdsAndExactWeights() {
        ProblemImportService.Row row = row(2, "Broken build", "New free-text category", "1", "1.250000000000000001");

        ProblemImportService.Outcome outcome = imports.confirm("flow-1", 4,
                List.of(row));

        assertFalse(outcome.report().readyToImport());
        assertEquals(1, outcome.report().importedRows());
        assertEquals(2, outcome.report().rows().getFirst().rowNumber());
        ArgumentCaptor<FlowCommands.Problems> command = ArgumentCaptor.forClass(FlowCommands.Problems.class);
        verify(flows).saveProblems(eq("flow-1"), eq(4L), command.capture());
        FlowProblem imported = command.getValue().problems().getFirst();
        assertTrue(imported.id().startsWith("P-IMPORT-"));
        assertNotEquals("EXCEL-ID-77", imported.id());
        assertEquals(new BigDecimal("1.250000000000000001"), imported.weight());
        assertEquals("PRJ-A", imported.projectCode());
        assertEquals("PRJ-A", imported.projectId());
        assertEquals("New free-text category", imported.category());
    }

    @Test
    void reportsMissingFieldsBadNumbersUnknownProjectsAndDecimalOverflowWithoutSaving() {
        ProblemImportService.Report report = imports.preview("flow-1", 4, List.of(
                row(2, "", "Category", "1", "2"),
                row(3, "Bad frequency", "Category", "1.5", "2"),
                row(4, "Bad weight", "Category", "1", "1.1234567890123456789"),
                new ProblemImportService.Row(5, "Unknown project", "Category", "", "1", "2", "PRJ-X")));

        assertFalse(report.readyToImport());
        assertEquals(4, report.failedRows());
        assertTrue(report.rows().get(0).issues().stream().anyMatch(issue -> issue.field().equals("problemName")));
        assertTrue(report.rows().get(1).issues().stream().anyMatch(issue -> issue.field().equals("frequency")));
        assertTrue(report.rows().get(2).issues().stream().anyMatch(issue -> issue.field().equals("weight")));
        assertTrue(report.rows().get(3).issues().stream().anyMatch(issue -> issue.field().equals("projectId")));
        verify(flows, never()).saveProblems(anyString(), anyLong(), any());
    }

    @Test
    void allowsMatchingFieldsWhenWeightDiffers() {
        List<ProblemImportService.Row> rows = List.of(
                new ProblemImportService.Row(2, "Same problem", "Category", "Description", "5", "2", "PRJ-A"),
                new ProblemImportService.Row(3, "Same problem", "Category", "Description", "5", "3", "PRJ-A"));

        ProblemImportService.Report report = imports.preview("flow-1", 4, rows);

        assertTrue(report.readyToImport());
        assertEquals(2, report.validRows());
        assertEquals(0, report.failedRows());
    }

    @Test
    void rejectsNumericallyEqualWeightsForDuplicatesWithinImportAndUpsertsAgainstExistingProblems() {
        List<ProblemImportService.Row> rows = List.of(
                new ProblemImportService.Row(2, "Same problem", "Category", "Description", "5", "2", "PRJ-A"),
                new ProblemImportService.Row(3, "Same problem", "Category", "Description", "5", "2.0", "PRJ-A"));

        ProblemImportService.Report report = imports.preview("flow-1", 4, rows);

        assertFalse(report.readyToImport());
        assertEquals(1, report.validRows());
        assertEquals(1, report.failedRows());
        assertTrue(report.rows().get(1).issues().stream()
                .anyMatch(issue -> issue.message().contains("ข้อมูลซ้ำ")));

        // Re-exporting an identical row against existing problems is allowed (upserts cleanly without duplicating)
        FlowProblem existing = new FlowProblem("old-id", "Same problem", "Category", "PRJ-A", "PRJ-A",
                "Description", 5, new BigDecimal("2.0"));
        CarFlow current = detail.flow().toBuilder().problems(List.of(existing)).build();
        detail = new FlowViews.FlowDetail(current, null, null, true, false);
        when(flows.get("flow-1")).thenReturn(detail);
        ProblemImportService.Report againstExisting = imports.preview("flow-1", 4,
                List.of(new ProblemImportService.Row(4, "Same problem", "Category", "Description", "5", "2", "PRJ-A")));

        assertTrue(againstExisting.readyToImport());
        assertEquals(1, againstExisting.validRows());
        assertEquals(0, againstExisting.failedRows());
    }

    @Test
    void skipsEmptyRowsAndRejectsAStalePreviewVersion() {
        ProblemImportService.Report report = imports.preview("flow-1", 4, List.of(
                new ProblemImportService.Row(2, "", "", "", "", "", ""),
                row(3, "Usable row", "Category", "1", "1")));
        assertEquals(1, report.skippedRows());
        assertTrue(report.readyToImport());

        when(flows.get("flow-1")).thenReturn(detail);
        org.junit.jupiter.api.Assertions.assertThrows(
                car.domain.error.VersionConflictException.class,
                () -> imports.preview("flow-1", 3, List.of(row(3, "Usable row", "Category", "1", "1"))));
    }

    private static ProblemImportService.Row row(int number, String name, String category, String frequency, String weight) {
        return new ProblemImportService.Row(number, name, category, "Description", frequency, weight, "PRJ-A");
    }
}
