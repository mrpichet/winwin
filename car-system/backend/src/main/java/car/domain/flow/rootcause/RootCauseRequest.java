package car.domain.flow.rootcause;

import java.util.List;

/**
 * ข้อมูลนำเข้าของตัวสร้างสาเหตุ.
 *
 * @param method       วิธีวิเคราะห์
 * @param category     ชื่อหมวดปัญหาที่เลือกในขั้นที่ 5
 * @param descriptions ชื่อ/รายละเอียดของปัญหาในหมวด (ข้อความจากผู้ใช้ — untrusted)
 * @param pastCauses   สาเหตุที่ยืนยันแล้วจาก CAR ก่อนหน้าในหมวดเดียวกัน (เรียงตามความถี่)
 */
public record RootCauseRequest(RootCauseMethodType method, String category, List<String> descriptions,
                               List<PastCause> pastCauses) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public RootCauseRequest {
        descriptions = descriptions == null ? List.of() : List.copyOf(descriptions);
        pastCauses = pastCauses == null ? List.of() : List.copyOf(pastCauses);
    }
}
