package car.api;

import car.api.controller.FlowController;
import car.application.flow.CarFlowService;
import car.application.flow.ProblemImportService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup;

class ProblemImportControllerTest {
    private final ProblemImportService imports = mock(ProblemImportService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = standaloneSetup(new FlowController(mock(CarFlowService.class), imports)).build();
    }

    @Test
    void previewMapsRequestRowsToSharedImportService() throws Exception {
        ProblemImportService.Report report = new ProblemImportService.Report(1, 1, 0, 0, 0, true,
                List.of(), List.of(new ProblemImportService.RowResult(2, ProblemImportService.RowStatus.VALID, List.of())));
        when(imports.preview(eq("flow-1"), eq(4L), anyList())).thenReturn(report);

        mvc.perform(post("/api/v1/flows/flow-1/problems/import/preview")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":4,"rows":[{"rowNumber":2,"problemName":"Broken build",
                                "category":"Quality","description":"Fails","frequency":"3",
                                "weight":"1.234567890123456789","projectId":"PRJ-A"}]}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readyToImport").value(true))
                .andExpect(jsonPath("$.rows[0].rowNumber").value(2));

        verify(imports).preview(eq("flow-1"), eq(4L), anyList());
    }

    @Test
    void confirmationReturns422WithRowErrorsWhenImportIsNotSaved() throws Exception {
        ProblemImportService.Report report = new ProblemImportService.Report(1, 0, 1, 0, 0, false,
                List.of(), List.of(new ProblemImportService.RowResult(2, ProblemImportService.RowStatus.INVALID,
                List.of(new ProblemImportService.RowIssue("problemName", "Name required")))));
        when(imports.confirm(eq("flow-1"), eq(4L), anyList()))
                .thenReturn(new ProblemImportService.Outcome(report, null));

        mvc.perform(post("/api/v1/flows/flow-1/problems/import")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"version":4,"rows":[{"rowNumber":2,"problemName":"",
                                "category":"Quality","description":"Fails","frequency":"3",
                                "weight":"2","projectId":"PRJ-A"}]}
                                """))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.report.failedRows").value(1))
                .andExpect(jsonPath("$.report.rows[0].issues[0].field").value("problemName"))
                .andExpect(jsonPath("$.flow").value((Object) null));

        verify(imports).confirm(eq("flow-1"), eq(4L), anyList());
    }
}
