package com.example.car.domain.model;

import java.time.OffsetDateTime;

/**
 * หลักฐานแนบ (ลิงก์ http/https หรือคำอธิบาย).
 *
 * @param id          รหัส
 * @param title       ชื่อหลักฐาน
 * @param url         ลิงก์ (รับเฉพาะ http/https, อาจว่างได้)
 * @param description คำอธิบาย
 * @param methodId    รหัสวิธีวิเคราะห์ที่หลักฐานนี้เป็นผลลัพธ์ (อาจเป็น null)
 * @param addedBy     ผู้แนบ
 * @param addedAt     เวลาแนบ
 */
public record Evidence(String id, String title, String url, String description, String methodId, String addedBy,
                       OffsetDateTime addedAt) {
}
