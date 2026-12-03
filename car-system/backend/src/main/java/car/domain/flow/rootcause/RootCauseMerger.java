package car.domain.flow.rootcause;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * กำหนดที่มา (source) ของรายการที่ผู้ใช้บันทึก โดยเทียบกับค่าระบบ — ไม่เชื่อ source ที่ client ส่งมา.
 */
public final class RootCauseMerger {

    private RootCauseMerger() {
    }

    /**
     * รวมรายการที่ผู้ใช้ส่งมากับค่าระบบ.
     *
     * <ul>
     *   <li>รหัสตรงกับรายการระบบและเนื้อหาเหมือนเดิม → คง source ของระบบ</li>
     *   <li>รหัสตรงกับรายการระบบแต่เนื้อหาเปลี่ยน → USER_EDITED</li>
     *   <li>รหัสไม่มีในค่าระบบ → USER_ADDED</li>
     * </ul>
     *
     * @param system ค่าระบบ (อาจเป็น null ถ้าไม่เคยสร้าง)
     * @param edited รายการที่ผู้ใช้ส่งมา
     * @return ผลวิเคราะห์ที่กำหนด source แล้ว
     */
    public static RootCauseAnalysis merge(RootCauseAnalysis system, RootCauseAnalysis edited) {
        // Step 1: ดัชนีค่าระบบตามรหัส (เฉพาะวิธีเดียวกัน)
        Map<String, RootCauseItem> sys = system == null || system.method() != edited.method() ? Map.of()
                : system.items().stream().collect(Collectors.toMap(RootCauseItem::id, Function.identity(), (a, b) -> a));
        // Step 2: กำหนด source ทีละรายการ
        List<RootCauseItem> out = new ArrayList<>();
        for (RootCauseItem item : edited.items()) {
            RootCauseItem original = sys.get(item.id());
            ItemSource source;
            if (original == null) {
                source = ItemSource.USER_ADDED;
            } else if (original.sameContent(item)) {
                source = original.source();
            } else {
                source = ItemSource.USER_EDITED;
            }
            out.add(item.withSource(source));
        }
        return RootCauseAnalysis.of(edited.method(), out);
    }
}
