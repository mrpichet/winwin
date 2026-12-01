package com.example.car.domain.model;

/**
 * รายการต้นทุน: amount = quantity × unitCost.
 *
 * @param id       รหัส
 * @param type     ประเภท (ต้นทุนปัญหา COPQ หรือ ต้นทุนมาตรการ)
 * @param label    คำอธิบาย เช่น "แก้ไขงานซ้ำ (rework)"
 * @param quantity ปริมาณ เช่น จำนวนครั้ง/ชั่วโมง
 * @param unitCost ต้นทุนต่อหน่วย (บาท)
 * @param actionId รหัสมาตรการที่เกี่ยวข้อง (สำหรับต้นทุนมาตรการ อาจเป็น null)
 */
public record CostItem(String id, CostType type, String label, double quantity, double unitCost, String actionId) {

    /**
     * คำนวณจำนวนเงิน.
     *
     * @return quantity × unitCost
     */
    public double amount() {
        return quantity * unitCost;
    }
}
