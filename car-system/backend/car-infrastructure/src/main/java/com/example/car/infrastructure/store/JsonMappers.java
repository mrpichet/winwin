package com.example.car.infrastructure.store;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.example.car.domain.model.analysis.AnalysisData;
import com.example.car.domain.model.analysis.BottleneckData;
import com.example.car.domain.model.analysis.ExternalResultData;
import com.example.car.domain.model.analysis.FishboneData;
import com.example.car.domain.model.analysis.FiveWhysData;
import com.example.car.domain.model.analysis.FmeaData;
import com.example.car.domain.model.analysis.OdcData;
import com.example.car.domain.model.analysis.ParetoData;
import com.example.car.domain.model.analysis.StatisticsData;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.cfg.DateTimeFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * สร้าง JsonMapper (Jackson 3) สำหรับไฟล์ snapshot.
 * <p>domain ไม่มี annotation ของ Jackson เลย การกำหนดชนิดแบบ polymorphic ของ {@link AnalysisData}
 * ทำผ่าน mix-in ที่นี่ เพื่อรักษาหลัก "car-domain เป็น Pure Java"</p>
 */
public final class JsonMappers {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private JsonMappers() {
    }

    /**
     * Mix-in ที่ระบุชนิดย่อยของ AnalysisData ด้วยฟิลด์ "type".
     */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
    @JsonSubTypes({
            @JsonSubTypes.Type(value = ParetoData.class, name = "PARETO"),
            @JsonSubTypes.Type(value = FmeaData.class, name = "FMEA"),
            @JsonSubTypes.Type(value = FishboneData.class, name = "FISHBONE"),
            @JsonSubTypes.Type(value = FiveWhysData.class, name = "FIVE_WHYS"),
            @JsonSubTypes.Type(value = OdcData.class, name = "ODC"),
            @JsonSubTypes.Type(value = BottleneckData.class, name = "BOTTLENECK"),
            @JsonSubTypes.Type(value = StatisticsData.class, name = "STATISTICS"),
            @JsonSubTypes.Type(value = ExternalResultData.class, name = "EXTERNAL")
    })
    public interface AnalysisDataMixin {
    }

    /**
     * Mix-in ที่ให้ Jackson อ่าน/เขียนผ่านฟิลด์เท่านั้น (ไม่สนเมธอดช่วยอย่าง isReviewer() หรือ currentRound()).
     */
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY,
            getterVisibility = JsonAutoDetect.Visibility.NONE,
            isGetterVisibility = JsonAutoDetect.Visibility.NONE)
    public interface FieldsOnlyMixin {
    }

    /**
     * สร้าง mapper สำหรับ snapshot.
     *
     * @return JsonMapper
     */
    public static JsonMapper snapshotMapper() {
        // Step 1: ระบุ polymorphism ของ AnalysisData และใช้ฟิลด์เป็นหลักกับคลาส domain
        // Step 2: เวลาเก็บเป็น ISO-8601 พร้อม offset ไม่แปลงโซน
        return JsonMapper.builder()
                .addMixIn(AnalysisData.class, AnalysisDataMixin.class)
                .addMixIn(com.example.car.domain.model.Car.class, FieldsOnlyMixin.class)
                .addMixIn(com.example.car.domain.model.AnalysisRound.class, FieldsOnlyMixin.class)
                .addMixIn(com.example.car.domain.model.Cause.class, FieldsOnlyMixin.class)
                .addMixIn(com.example.car.domain.model.CorrectiveAction.class, FieldsOnlyMixin.class)
                .addMixIn(com.example.car.domain.model.Settings.class, FieldsOnlyMixin.class)
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                .configure(SerializationFeature.INDENT_OUTPUT, true)
                .configure(DateTimeFeature.WRITE_DATES_AS_TIMESTAMPS, false)
                .configure(DateTimeFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE, false)
                .build();
    }
}
