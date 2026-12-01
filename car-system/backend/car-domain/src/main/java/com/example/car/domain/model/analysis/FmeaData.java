package com.example.car.domain.model.analysis;

import java.util.List;

/**
 * ตาราง FMEA.
 *
 * @param items รายการ failure mode
 */
public record FmeaData(List<FmeaItem> items) implements AnalysisData {

    /**
     * สร้างข้อมูลพร้อมทำสำเนารายการ.
     *
     * @param items รายการ
     */
    public FmeaData {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
