package com.example.car.domain.model.analysis;

/**
 * ข้อมูลของผลวิเคราะห์แต่ละชนิด (sealed: ชนิดทั้งหมดถูกกำหนดตายตัว ทำให้ switch ครอบคลุมครบ).
 */
public sealed interface AnalysisData
        permits ParetoData, FmeaData, FishboneData, FiveWhysData, OdcData, BottleneckData, StatisticsData,
        ExternalResultData {
}
