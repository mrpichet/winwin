package com.example.car.domain.model;

import java.util.List;

/**
 * ชุดค่าตัวเลือก ODC (ตั้งค่าได้ ค่าเริ่มต้นตามแนวทาง ODC แล้วให้องค์กรปรับเอง).
 *
 * @param defectTypes ชนิดข้อบกพร่อง
 * @param triggers    สิ่งกระตุ้นที่ทำให้พบ
 * @param activities  กิจกรรมที่พบ
 * @param impacts     ผลกระทบ
 */
public record OdcOptions(List<String> defectTypes, List<String> triggers, List<String> activities,
                         List<String> impacts) {

    /**
     * สร้างชุดค่าพร้อมทำสำเนารายการ.
     *
     * @param defectTypes ชนิดข้อบกพร่อง
     * @param triggers    สิ่งกระตุ้น
     * @param activities  กิจกรรม
     * @param impacts     ผลกระทบ
     */
    public OdcOptions {
        defectTypes = defectTypes == null ? List.of() : List.copyOf(defectTypes);
        triggers = triggers == null ? List.of() : List.copyOf(triggers);
        activities = activities == null ? List.of() : List.copyOf(activities);
        impacts = impacts == null ? List.of() : List.copyOf(impacts);
    }
}
