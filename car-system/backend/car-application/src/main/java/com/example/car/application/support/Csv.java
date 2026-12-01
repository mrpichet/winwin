package com.example.car.application.support;

import java.util.ArrayList;
import java.util.List;

/**
 * อ่าน/เขียน CSV อย่างง่าย (RFC 4180) โดยไม่ใช้ไลบรารีภายนอก พร้อมป้องกัน CSV/formula injection ตอนเขียน.
 */
public final class Csv {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private Csv() {
    }

    /**
     * แยก CSV เป็นแถวและคอลัมน์ (รองรับเครื่องหมายคำพูดและขึ้นบรรทัดใหม่ในช่อง).
     *
     * @param text ข้อความ CSV
     * @return รายการแถว แต่ละแถวเป็นรายการคอลัมน์
     */
    public static List<List<String>> parse(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        // Step 1: ตัด BOM ถ้ามี
        String s = text.startsWith("﻿") ? text.substring(1) : text;
        // Step 2: อ่านทีละตัวอักษรด้วย state machine เล็ก ๆ
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (quoted) {
                if (ch == '"' && i + 1 < s.length() && s.charAt(i + 1) == '"') {
                    cell.append('"');
                    i++;
                } else if (ch == '"') {
                    quoted = false;
                } else {
                    cell.append(ch);
                }
            } else if (ch == '"') {
                quoted = true;
            } else if (ch == ',' || ch == '\t') {
                row.add(cell.toString().trim());
                cell.setLength(0);
            } else if (ch == '\n' || ch == '\r') {
                if (ch == '\r' && i + 1 < s.length() && s.charAt(i + 1) == '\n') {
                    i++;
                }
                row.add(cell.toString().trim());
                cell.setLength(0);
                addIfNotEmpty(rows, row);
                row = new ArrayList<>();
            } else {
                cell.append(ch);
            }
        }
        // Step 3: แถวสุดท้าย
        row.add(cell.toString().trim());
        addIfNotEmpty(rows, row);
        return rows;
    }

    /**
     * เพิ่มแถวถ้าไม่ใช่แถวว่าง.
     *
     * @param rows รายการแถว
     * @param row  แถว
     */
    private static void addIfNotEmpty(List<List<String>> rows, List<String> row) {
        if (row.stream().anyMatch(c -> !c.isEmpty())) {
            rows.add(row);
        }
    }

    /**
     * ทำให้ค่าในช่องปลอดภัย: ป้องกัน formula injection (ค่าที่ขึ้นต้นด้วย = + - @ tab หรือ CR
     * จะถูกนำหน้าด้วย ' ) แล้วครอบด้วยเครื่องหมายคำพูดเสมอ.
     *
     * @param value ค่า
     * @return ค่าที่ปลอดภัยสำหรับ CSV
     */
    public static String cell(Object value) {
        // Step 1: แปลงเป็นข้อความ
        String v = value == null ? "" : String.valueOf(value);
        // Step 2: ป้องกัน formula injection
        if (!v.isEmpty() && "=+-@\t\r".indexOf(v.charAt(0)) >= 0) {
            v = "'" + v;
        }
        // Step 3: escape เครื่องหมายคำพูดและครอบ
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }

    /**
     * สร้างหนึ่งบรรทัด CSV.
     *
     * @param values ค่าของแต่ละคอลัมน์
     * @return บรรทัด CSV (ลงท้ายด้วย CRLF)
     */
    public static String line(Object... values) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < values.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(cell(values[i]));
        }
        return sb.append("\r\n").toString();
    }
}
