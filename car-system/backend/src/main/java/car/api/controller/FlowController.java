package car.api.controller;

import car.api.dto.FlowDtos;
import car.api.dto.FlowDtos.FlowDetailResponse;
import car.api.dto.ProblemImportDtos;
import car.application.flow.CarFlowService;
import car.application.flow.FlowCommands;
import car.application.flow.FlowViews;
import car.application.flow.ProblemImportService;
import car.domain.flow.EffectivenessResult;
import car.domain.flow.ProblemGroup;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST API ของ CAR Flow 9 ขั้นตอน (Organization CAR และ Project CAR ใช้ endpoint ชุดเดียวกัน).
 *
 * <p>ทุกคำขอแก้ไขส่ง {@code version} (optimistic locking → 409) และคืนรายละเอียดล่าสุดทั้งก้อน;
 * ข้อมูลไม่ครบ → 400 พร้อม field errors, ไม่มีสิทธิ์ → 403, ไม่พบ → 404.</p>
 */
@RestController
@Validated
@RequestMapping("/api/v1/flows")
public class FlowController {

    private static final String ID = "^[A-Za-z0-9-]{1,60}$";

    private final CarFlowService service;
    private final ProblemImportService problemImports;

    /**
     * สร้าง controller.
     *
     * @param service use case
     */
    public FlowController(CarFlowService service, ProblemImportService problemImports) {
        this.service = service;
        this.problemImports = problemImports;
    }

    /**
     * รายการ CAR Flow ที่ผู้ใช้มีสิทธิ์ดู.
     *
     * @return รายการ
     */
    @GetMapping
    public List<FlowViews.FlowListItem> list() {
        return service.list();
    }

    /**
     * ขั้นที่ 1: สร้าง CAR Flow.
     *
     * @param body ขอบเขตและเทคนิค
     * @return รายละเอียด (201)
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FlowDetailResponse create(@Valid @RequestBody FlowDtos.ScopeBody body) {
        return FlowDetailResponse.of(service.create(body.toCommand()));
    }

    /**
     * รายละเอียด.
     *
     * @param id รหัส
     * @return รายละเอียด
     */
    @GetMapping("/{id}")
    public FlowDetailResponse get(@PathVariable @Pattern(regexp = ID) String id) {
        return FlowDetailResponse.of(service.get(id));
    }

    /** ลบ CAR Flow หลังผู้ใช้ยืนยัน. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable @Pattern(regexp = ID) String id, @RequestParam long version) {
        service.delete(id, version);
    }

    /**
     * ขั้นที่ 1: แก้ไขขอบเขต.
     *
     * @param id   รหัส
     * @param body ขอบเขต (ต้องมี version)
     * @return รายละเอียด
     */
    @PutMapping("/{id}/scope")
    public FlowDetailResponse scope(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.ScopeBody body) {
        long version = body.version() == null ? -1 : body.version();
        return FlowDetailResponse.of(service.updateScope(id, version, body.toCommand()));
    }

    /**
     * ขั้นที่ 2: ตารางปัญหา.
     *
     * @param id   รหัส
     * @param body ปัญหาและลำดับคอลัมน์
     * @return รายละเอียด
     */
    @PutMapping("/{id}/problems")
    public FlowDetailResponse problems(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.ProblemsBody body) {
        return FlowDetailResponse.of(service.saveProblems(id, body.version(), new FlowCommands.Problems(body.problems(), body.columnOrder())));
    }

    @PostMapping("/{id}/problems/import/preview")
    public ProblemImportService.Report previewProblemImport(@PathVariable @Pattern(regexp = ID) String id,
                                                            @Valid @RequestBody ProblemImportDtos.ImportBody body) {
        return problemImports.preview(id, body.version(), body.toCommand());
    }

    @PostMapping("/{id}/problems/import")
    public ResponseEntity<ProblemImportDtos.ConfirmResponse> importProblems(
            @PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody ProblemImportDtos.ImportBody body) {
        ProblemImportService.Outcome outcome = problemImports.confirm(id, body.version(), body.toCommand());
        ProblemImportDtos.ConfirmResponse response = new ProblemImportDtos.ConfirmResponse(outcome.report(),
                outcome.flow() == null ? null : FlowDetailResponse.of(outcome.flow()));
        return ResponseEntity.status(outcome.flow() == null ? HttpStatus.UNPROCESSABLE_ENTITY : HttpStatus.OK)
                .body(response);
    }

    /**
     * ขั้นที่ 3: ขอข้อเสนอการจัดกลุ่ม (ไม่บันทึก).
     *
     * @param id รหัส
     * @return กลุ่มที่เสนอ
     */
    @PostMapping("/{id}/groups/suggest")
    public List<ProblemGroup> suggestGroups(@PathVariable @Pattern(regexp = ID) String id) {
        return service.suggestGroups(id);
    }

    /**
     * ขั้นที่ 3: บันทึกกลุ่ม.
     *
     * @param id   รหัส
     * @param body กลุ่ม
     * @return รายละเอียด
     */
    @PutMapping("/{id}/groups")
    public FlowDetailResponse groups(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.GroupsBody body) {
        return FlowDetailResponse.of(service.saveGroups(id, body.version(), new FlowCommands.Groups(body.groups())));
    }

    /**
     * ขั้นที่ 4: น้ำหนัก เทคนิค alpha.
     *
     * @param id   รหัส
     * @param body ค่าคำนวณ
     * @return รายละเอียด (รวมผลวิเคราะห์)
     */
    @PutMapping("/{id}/calculation")
    public FlowDetailResponse calculation(@PathVariable @Pattern(regexp = ID) String id,
                                          @Valid @RequestBody FlowDtos.CalculationBody body) {
        return FlowDetailResponse.of(service.saveCalculation(id, body.version(),
                new FlowCommands.Calculation(body.technique(), body.alpha(), body.weights())));
    }

    /**
     * ขั้นที่ 5: เลือกหมวด.
     *
     * @param id   รหัส
     * @param body การเลือก
     * @return รายละเอียด
     */
    @PutMapping("/{id}/selection")
    public FlowDetailResponse selection(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.SelectionBody body) {
        return FlowDetailResponse.of(service.saveSelection(id, body.version(), new FlowCommands.Selection(body.selectedGroupIds(), body.reason())));
    }

    /**
     * ขั้นที่ 6: สร้างผลวิเคราะห์สาเหตุอัตโนมัติ.
     *
     * @param id   รหัส
     * @param body วิธีและความยินยอม LLM
     * @return รายละเอียด
     */
    @PostMapping("/{id}/root-cause/generate")
    public FlowDetailResponse generateRootCause(@PathVariable @Pattern(regexp = ID) String id,
                                                @Valid @RequestBody FlowDtos.GenerateRootCauseBody body) {
        return FlowDetailResponse.of(service.generateRootCause(id, body.version(),
                new FlowCommands.GenerateRootCause(body.method(), body.useLlm(), body.llmConsent())));
    }

    /**
     * ขั้นที่ 6: บันทึกการแก้ไขสาเหตุ.
     *
     * @param id   รหัส
     * @param body ผลที่แก้ไข
     * @return รายละเอียด
     */
    @PutMapping("/{id}/root-cause")
    public FlowDetailResponse saveRootCause(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.RootCauseBody body) {
        return FlowDetailResponse.of(service.saveRootCause(id, body.version(), new FlowCommands.SaveRootCause(body.analysis().toDomain())));
    }

    /**
     * ขั้นที่ 6: Reset กลับค่าระบบ.
     *
     * @param id   รหัส
     * @param body version
     * @return รายละเอียด
     */
    @PostMapping("/{id}/root-cause/reset")
    public FlowDetailResponse resetRootCause(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.VersionBody body) {
        return FlowDetailResponse.of(service.resetRootCause(id, body.version()));
    }

    /**
     * ขั้นที่ 7: ยืนยันสาเหตุ.
     *
     * @param id   รหัส
     * @param body สาเหตุ
     * @return รายละเอียด
     */
    @PutMapping("/{id}/causes")
    public FlowDetailResponse causes(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.CausesBody body) {
        return FlowDetailResponse.of(service.saveCauses(id, body.version(), new FlowCommands.Causes(body.causes())));
    }

    /**
     * ขั้นที่ 8: มาตรการ.
     *
     * @param id   รหัส
     * @param body มาตรการและการยืนยัน
     * @return รายละเอียด (รวม proposal)
     */
    @PutMapping("/{id}/actions")
    public FlowDetailResponse actions(@PathVariable @Pattern(regexp = ID) String id, @Valid @RequestBody FlowDtos.ActionsBody body) {
        return FlowDetailResponse.of(service.saveActions(id, body.version(), new FlowCommands.Actions(body.actions(), body.confirm())));
    }

    /**
     * ขั้นที่ 9: ผลตรวจประสิทธิผล.
     *
     * @param id   รหัส
     * @param body ผลตรวจ
     * @return รายละเอียด
     */
    @PutMapping("/{id}/effectiveness")
    public FlowDetailResponse effectiveness(@PathVariable @Pattern(regexp = ID) String id,
                                            @Valid @RequestBody FlowDtos.EffectivenessBody body) {
        return FlowDetailResponse.of(service.saveEffectiveness(id, body.version(), new FlowCommands.Effectiveness(
                new EffectivenessResult(body.measures(), body.checkedOn(), body.conclusion()))));
    }
}
