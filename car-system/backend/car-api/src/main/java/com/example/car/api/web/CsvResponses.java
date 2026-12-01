package com.example.car.api.web;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.nio.charset.StandardCharsets;

/**
 * สร้างคำตอบไฟล์ CSV (UTF-8 พร้อม BOM เพื่อให้ Excel แสดงภาษาไทยถูกต้อง).
 */
public final class CsvResponses {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private CsvResponses() {
    }

    /**
     * ห่อเนื้อหา CSV เป็นไฟล์ดาวน์โหลด.
     *
     * @param csv      เนื้อหา CSV
     * @param filename ชื่อไฟล์ (ASCII)
     * @return ResponseEntity
     */
    public static ResponseEntity<byte[]> attachment(String csv, String filename) {
        // Step 1: แปลงเป็นไบต์ UTF-8
        byte[] body = csv.getBytes(StandardCharsets.UTF_8);
        // Step 2: กำหนด header ดาวน์โหลด
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename).build().toString())
                .body(body);
    }
}
