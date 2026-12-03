package car.application.flow;

import car.domain.flow.rootcause.ItemSource;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.flow.rootcause.RootCauseGenerator;
import car.domain.flow.rootcause.RootCauseRequest;
import car.domain.flow.rootcause.RootCauseSchema;

import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * เรียกตัวสร้างหลัก (เช่น LLM) และ fallback ไปตัวสร้างสำรอง (RuleBased) อัตโนมัติเมื่อผิดพลาดหรือผลไม่ผ่าน schema.
 */
public class FallbackRootCauseGenerator {

    private static final Logger LOG = Logger.getLogger(FallbackRootCauseGenerator.class.getName());

    /**
     * ผลการสร้าง.
     *
     * @param analysis ผลวิเคราะห์
     * @param source   ตัวสร้างที่ใช้จริง
     * @param note     หมายเหตุ (เช่น เหตุผลที่ fallback) หรือ null
     */
    public record Generated(RootCauseAnalysis analysis, ItemSource source, String note) {
    }

    private final RootCauseGenerator primary;
    private final RootCauseGenerator fallback;

    /**
     * สร้างตัวห่อ.
     *
     * @param primary  ตัวสร้างหลัก
     * @param fallback ตัวสร้างสำรอง
     */
    public FallbackRootCauseGenerator(RootCauseGenerator primary, RootCauseGenerator fallback) {
        this.primary = primary;
        this.fallback = fallback;
    }

    /**
     * สร้างผลวิเคราะห์พร้อม fallback.
     *
     * @param request ข้อมูลนำเข้า
     * @return ผลการสร้าง
     */
    public Generated generate(RootCauseRequest request) {
        // Step 1: ลองตัวสร้างหลัก และตรวจ schema ซ้ำ (ไม่เชื่อผลภายนอก)
        try {
            RootCauseAnalysis a = primary.generate(request);
            if (a != null && a.method() == request.method() && RootCauseSchema.validate(a).isEmpty()) {
                return new Generated(a, primary.source(), null);
            }
            LOG.warning("Primary root-cause generator returned an invalid result; falling back");
        } catch (RuntimeException e) {
            LOG.log(Level.WARNING, "Primary root-cause generator failed; falling back: {0}", e.getMessage());
        }
        // Step 2: ใช้ตัวสร้างสำรอง
        return new Generated(fallback.generate(request), fallback.source(),
                "ตัวสร้างด้วย LLM ใช้งานไม่ได้หรือผลไม่ผ่านการตรวจ จึงใช้ระบบกฎแทน");
    }
}
