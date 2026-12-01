package com.example.car.domain.calc;

import com.example.car.domain.model.analysis.FmeaItem;

/**
 * ผลคำนวณ FMEA ต่อแถว.
 *
 * @param item                 ข้อมูลเดิม
 * @param rpn                  Risk Priority Number = S × O × D
 * @param highRpn              RPN ถึงเกณฑ์สูง
 * @param highSeverity         Severity ถึงเกณฑ์สูง
 * @param highSeverityLowRpn   Severity สูงแต่ RPN รวมไม่สูง (ต้องไฮไลต์ให้เห็น)
 * @param missingRationale     ขาดเหตุผลของคะแนนบางด้าน (กติกาข้อ 8)
 */
public record FmeaRow(FmeaItem item, int rpn, boolean highRpn, boolean highSeverity, boolean highSeverityLowRpn,
                      boolean missingRationale) {
}
