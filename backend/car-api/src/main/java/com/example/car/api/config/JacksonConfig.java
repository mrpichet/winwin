package com.example.car.api.config;

import com.example.car.domain.model.analysis.AnalysisData;
import com.example.car.infrastructure.store.JsonMappers;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.cfg.DateTimeFeature;

/**
 * ตั้งค่า Jackson ของ REST API.
 */
@Configuration
public class JacksonConfig {

    /**
     * ปรับ JsonMapper ของ Spring: รองรับ AnalysisData แบบ polymorphic ("type") และคง offset ของเวลา.
     *
     * @return customizer
     */
    @Bean
    public JsonMapperBuilderCustomizer carJsonCustomizer() {
        // Step 1: ใช้ mix-in เดียวกับ snapshot เพื่อไม่ต้องใส่ annotation ใน domain
        // Step 2: เวลาเป็น ISO-8601 พร้อม offset และไม่แปลงเป็น UTC
        // Step 3: ยอมรับฟิลด์เกิน (เช่นค่าคำนวณที่ client ส่งกลับมา) และฟิลด์ boolean/ตัวเลขที่ไม่ส่งใช้ค่าเริ่มต้น
        return builder -> builder
                .addMixIn(AnalysisData.class, JsonMappers.AnalysisDataMixin.class)
                .configure(DateTimeFeature.WRITE_DATES_AS_TIMESTAMPS, false)
                .configure(DateTimeFeature.ADJUST_DATES_TO_CONTEXT_TIME_ZONE, false)
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
                .configure(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES, false);
    }
}
