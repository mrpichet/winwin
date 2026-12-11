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
                          @Size(max = 100) String projectId) {
        ProblemImportService.Row toCommand() {
            return new ProblemImportService.Row(rowNumber, problemName, category, description,
                    frequency, weight, projectId);
        }
    }

    public record ImportBody(@NotNull @Positive Long version,
                             @NotNull @Size(min = 1, max = 500) List<@NotNull @Valid RowBody> rows) {
        public List<ProblemImportService.Row> toCommand() {
            return rows.stream().map(RowBody::toCommand).toList();
        }
    }

    public record ConfirmResponse(ProblemImportService.Report report, FlowDtos.FlowDetailResponse flow) {
    }
}
