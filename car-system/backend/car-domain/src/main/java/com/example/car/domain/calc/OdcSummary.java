package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.OdcData;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * สรุปผล ODC อัตโนมัติอย่างง่าย: นับจำนวนต่อค่าของแต่ละมิติ เรียงมาก→น้อย.
 *
 * @param total      จำนวนข้อบกพร่องทั้งหมด
 * @param byType     จำนวนตามชนิดข้อบกพร่อง
 * @param byTrigger  จำนวนตามสิ่งกระตุ้น
 * @param byActivity จำนวนตามกิจกรรมที่พบ
 * @param byImpact   จำนวนตามผลกระทบ
 * @param topType    ชนิดที่พบมากที่สุด (หรือ null)
 */
public record OdcSummary(int total, Map<String, Long> byType, Map<String, Long> byTrigger,
                         Map<String, Long> byActivity, Map<String, Long> byImpact, String topType) {

    /**
     * สรุปข้อมูล ODC.
     *
     * @param records รายการข้อบกพร่องที่จัดประเภทแล้ว
     * @return ผลสรุป
     */
    public static OdcSummary of(List<OdcData.OdcRecord> records) {
        // Step 1: นับตามแต่ละมิติ
        Map<String, Long> type = count(records, OdcData.OdcRecord::defectType);
        // Step 2: หาค่าสูงสุดของชนิดข้อบกพร่อง
        String top = type.isEmpty() ? null : type.keySet().iterator().next();
        return new OdcSummary(records.size(), type, count(records, OdcData.OdcRecord::trigger),
                count(records, OdcData.OdcRecord::activity), count(records, OdcData.OdcRecord::impact), top);
    }

    /**
     * นับจำนวนตามค่าที่ดึงออกมา เรียงมาก→น้อย.
     *
     * @param records รายการ
     * @param key     ฟังก์ชันดึงค่า
     * @return แผนที่ค่า → จำนวน (คงลำดับ)
     */
    private static Map<String, Long> count(List<OdcData.OdcRecord> records, Function<OdcData.OdcRecord, String> key) {
        // Step 1: group แล้วนับ (ค่าว่างแทนด้วย "(ไม่ระบุ)")
        Map<String, Long> raw = records.stream().collect(Collectors.groupingBy(
                r -> key.apply(r) == null || key.apply(r).isBlank() ? "(ไม่ระบุ)" : key.apply(r), Collectors.counting()));
        // Step 2: เรียงมาก→น้อย แล้วตามชื่อ
        return raw.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));
    }
}
