package car.infrastructure.store;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import car.domain.model.analysis.AnalysisData;
import car.domain.model.analysis.BottleneckData;
import car.domain.model.analysis.ExternalResultData;
import car.domain.model.analysis.FishboneData;
import car.domain.model.analysis.FiveWhysData;
import car.domain.model.analysis.FmeaData;
import car.domain.model.analysis.OdcData;
import car.domain.model.analysis.ParetoData;
import car.domain.model.analysis.StatisticsData;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.cfg.DateTimeFeature;
import tools.jackson.databind.json.JsonMapper;
import car.domain.flow.rootcause.FishboneAnalysis;
import car.domain.flow.rootcause.FiveWhysAnalysis;
import car.domain.flow.rootcause.FmeaAnalysis;
import car.domain.flow.rootcause.RootCauseAnalysis;
import car.domain.model.AnalysisRound;
import car.domain.model.Car;
import car.domain.model.Cause;
import car.domain.model.CorrectiveAction;
import car.domain.model.Settings;

/**
 * สร้าง JsonMapper (Jackson 3) สำหรับไฟล์ snapshot.
 * <p>domain ไม่มี annotation ของ Jackson เลย การกำหนดชนิดแบบ polymorphic ของ {@link AnalysisData}
 * ทำผ่าน mix-in ที่นี่ เพื่อรักษาหลัก "car.domain เป็น Pure Java"</p>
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
     * Mix-in ที่ระบุชนิดย่อยของ RootCauseAnalysis (sealed) ด้วยฟิลด์ "method".
     */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "method")
    @JsonSubTypes({
            @JsonSubTypes.Type(value = FishboneAnalysis.class, name = "FISHBONE"),
            @JsonSubTypes.Type(value = FiveWhysAnalysis.class, name = "FIVE_WHYS"),
            @JsonSubTypes.Type(value = FmeaAnalysis.class, name = "FMEA")
    })
    public interface RootCauseAnalysisMixin {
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
                .addMixIn(RootCauseAnalysis.class, RootCauseAnalysisMixin.class)
                .addMixIn(Car.class, FieldsOnlyMixin.class)
                .addMixIn(AnalysisRound.class, FieldsOnlyMixin.class)
                .addMixIn(Cause.class, FieldsOnlyMixin.class)
                .addMixIn(CorrectiveAction.class, FieldsOnlyMixin.class)
                .addMixIn(Settings.class, FieldsOnlyMixin.class)
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                .configure(SerializationFeature.INDENT_OUTPUT, true)
                .configure(DateTimeFeature.WRITE_DATES_AS_TIMESTAMPS, false)
                .configure(DateTimeFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE, false)
                .build();
    }
}
