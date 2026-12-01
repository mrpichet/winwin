package com.example.car.domain.model.analysis;

import com.example.car.domain.model.AnalysisKind;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * ผลวิเคราะห์หนึ่งชิ้นที่แนบในรอบวิเคราะห์ (เป็น Evidence ของวิธีวิเคราะห์ที่ใช้).
 *
 * @param id        รหัส
 * @param kind      ชนิด
 * @param methodId  รหัสวิธีใน Catalog
 * @param title     ชื่อ
 * @param causeIds  สาเหตุที่ผลนี้สนับสนุน
 * @param createdBy ผู้สร้าง
 * @param createdAt เวลาสร้าง
 * @param data      ข้อมูลตามชนิด
 */
public record AnalysisArtifact(String id, AnalysisKind kind, String methodId, String title, List<String> causeIds,
                               String createdBy, OffsetDateTime createdAt, AnalysisData data) {

    /**
     * สร้างผลวิเคราะห์พร้อมทำสำเนารายการ.
     *
     * @param id        รหัส
     * @param kind      ชนิด
     * @param methodId  วิธี
     * @param title     ชื่อ
     * @param causeIds  สาเหตุที่เกี่ยวข้อง
     * @param createdBy ผู้สร้าง
     * @param createdAt เวลาสร้าง
     * @param data      ข้อมูล
     */
    public AnalysisArtifact {
        causeIds = causeIds == null ? List.of() : List.copyOf(causeIds);
    }
}
