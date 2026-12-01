package com.example.car.domain.model.analysis;

import java.util.List;

/**
 * ฟอร์มจัดประเภทข้อบกพร่องตาม ODC.
 *
 * @param records รายการข้อบกพร่องที่จัดประเภทแล้ว
 */
public record OdcData(List<OdcRecord> records) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param records รายการ
     */
    public OdcData {
        records = records == null ? List.of() : List.copyOf(records);
    }

    /**
     * ข้อบกพร่องหนึ่งรายการ.
     *
     * @param defectRef  รหัสอ้างอิงข้อบกพร่อง
     * @param defectType ชนิดข้อบกพร่อง
     * @param trigger    สิ่งกระตุ้นที่ทำให้พบ
     * @param activity   กิจกรรมที่พบ
     * @param impact     ผลกระทบ
     */
    public record OdcRecord(String defectRef, String defectType, String trigger, String activity, String impact) {
    }
}
