package com.example.car.application.support;

import java.util.List;

/**
 * ผลลัพธ์แบบแบ่งหน้า (server-side paging).
 *
 * @param items      รายการในหน้านี้
 * @param page       หมายเลขหน้า (เริ่ม 0)
 * @param size       ขนาดหน้า
 * @param totalItems จำนวนทั้งหมด
 * @param totalPages จำนวนหน้าทั้งหมด
 * @param <T>        ชนิดรายการ
 */
public record Page<T>(List<T> items, int page, int size, long totalItems, int totalPages) {

    /**
     * ตัดหน้าจากรายการทั้งหมด.
     *
     * @param all  รายการทั้งหมด (เรียงแล้ว)
     * @param page หมายเลขหน้า
     * @param size ขนาดหน้า
     * @param <T>  ชนิด
     * @return หน้าผลลัพธ์
     */
    public static <T> Page<T> of(List<T> all, int page, int size) {
        // Step 1: จำกัดค่าให้อยู่ในช่วงที่ปลอดภัย
        int s = Math.max(1, Math.min(size, 100));
        int p = Math.max(0, page);
        // Step 2: ตัดช่วงรายการ
        int from = Math.min(p * s, all.size());
        int to = Math.min(from + s, all.size());
        int pages = (int) Math.ceil(all.size() / (double) s);
        return new Page<>(List.copyOf(all.subList(from, to)), p, s, all.size(), pages);
    }
}
