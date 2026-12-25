package car.api.dto;

import car.application.flow.ProblemImportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Request and response DTOs for Step 2 Excel imports. */
public final class ProblemImportDtos {
    private ProblemImportDtos() {
    }

    public record RowBody(@Positive int rowNumber, @Size(max = 2000) String problemName,
                          @Size(max = 200) String category, @Size(max = 2000) String description,
                          @Size(max = 50) String frequency, @Size(max = 100) String weight,
                          @Size(max = 100) String projectId, @Size(max = 100) String metricValue,
                          @Size(max = 255) String sourceFileName, @Size(max = 150) String sourceSheetName) {
        public RowBody(int rowNumber, String problemName, String category, String description,
                       String frequency, String weight, String projectId, String metricValue) {
            this(rowNumber, problemName, category, description, frequency, weight, projectId, metricValue, null, null);
        }

        public RowBody(int rowNumber, String problemName, String category, String description,
                       String frequency, String weight, String projectId) {
            this(rowNumber, problemName, category, description, frequency, weight, projectId, null, null, null);
        }

        ProblemImportService.Row toCommand(String fallbackFile, String fallbackSheet) {
            String file = sourceFileName != null && !sourceFileName.isBlank() ? sourceFileName : fallbackFile;
            String sheet = sourceSheetName != null && !sourceSheetName.isBlank() ? sourceSheetName : fallbackSheet;
            return new ProblemImportService.Row(rowNumber, problemName, category, description,
                    frequency, weight, projectId, metricValue, file, sheet);
        }
    }

    public record ImportBody(@NotNull @Positive Long version,
                             @NotNull @Size(min = 1, max = 500) List<@NotNull @Valid RowBody> rows,
                             @Size(max = 255) String sourceFileName,
                             @Size(max = 150) String sourceSheetName) {
        public ImportBody(Long version, List<RowBody> rows) {
            this(version, rows, null, null);
        }

        public List<ProblemImportService.Row> toCommand() {
            return rows.stream().map(r -> r.toCommand(sourceFileName, sourceSheetName)).toList();
        }
    }

    public record ConfirmResponse(ProblemImportService.Report report, FlowDtos.FlowDetailResponse flow) {
    }
}
