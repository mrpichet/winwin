package com.example.car.domain.rules;

import com.example.car.domain.model.Car;
import com.example.car.domain.model.CarStatus;

import java.util.EnumSet;
import java.util.Set;

import static com.example.car.domain.model.CarStatus.*;

/**
 * ตาราง state machine ของ CAR (กติกาข้อ 11): การย้ายที่ไม่อยู่ในตารางนี้ถือว่าไม่อนุญาต.
 */
public final class CarStateMachine {

    /**
     * ป้องกันการสร้างอินสแตนซ์ (utility class).
     */
    private CarStateMachine() {
    }

    /**
     * คืนสถานะปลายทางที่ตาราง state machine อนุญาตจากสถานะปัจจุบันของ CAR (ยังไม่ตรวจเงื่อนไขอื่น).
     *
     * @param car CAR
     * @return ชุดสถานะปลายทางที่เป็นไปได้
     */
    public static Set<CarStatus> allowedTargets(Car car) {
        // Step 1: ใช้ pattern matching for switch กับสถานะปัจจุบัน
        return switch (car.getStatus()) {
            case DRAFT -> EnumSet.of(SUBMITTED);
            case SUBMITTED, TRIAGED -> car.getStatus() == SUBMITTED
                    ? EnumSet.of(TRIAGED, REJECTED, ON_HOLD)
                    : EnumSet.of(ANALYZING, REJECTED, ON_HOLD);
            case ANALYZING -> EnumSet.of(CAUSE_CONFIRMED, ON_HOLD);
            case CAUSE_CONFIRMED -> EnumSet.of(ACTION_PLANNED, ON_HOLD);
            case ACTION_PLANNED -> EnumSet.of(ACTION_APPROVED, ON_HOLD);
            case ACTION_APPROVED -> EnumSet.of(IN_PROGRESS, ON_HOLD);
            case IN_PROGRESS -> EnumSet.of(EFFECTIVENESS_CHECK, ON_HOLD);
            // ตรวจไม่ผ่านย้อนได้เฉพาะ Analyzing หรือ Action Planned ห้ามปิดตรง ๆ (ตรวจที่ CarRules)
            case EFFECTIVENESS_CHECK -> EnumSet.of(CLOSED, ANALYZING, ACTION_PLANNED, ON_HOLD);
            // กลับจาก On Hold ได้เฉพาะสถานะก่อนหน้า
            case ON_HOLD -> car.getPreviousStatus() == null ? EnumSet.noneOf(CarStatus.class)
                    : EnumSet.of(car.getPreviousStatus());
            // Closed: Reopen ไป Analyzing เท่านั้น
            case CLOSED -> EnumSet.of(ANALYZING);
            // Rejected: สถานะสิ้นสุด
            case REJECTED -> EnumSet.noneOf(CarStatus.class);
        };
    }

    /**
     * จำแนกชนิดการย้ายสถานะ.
     *
     * @param from สถานะต้นทาง
     * @param to   สถานะปลายทาง
     * @return ชนิดการย้าย
     */
    public static TransitionKind kindOf(CarStatus from, CarStatus to) {
        // Step 1: ตรวจกรณีพิเศษก่อน แล้วจึงถือเป็นการเดินหน้า
        if (to == REJECTED) {
            return TransitionKind.REJECT;
        }
        if (to == ON_HOLD) {
            return TransitionKind.HOLD;
        }
        if (from == ON_HOLD) {
            return TransitionKind.RESUME;
        }
        if (from == CLOSED) {
            return TransitionKind.REOPEN;
        }
        if (from == EFFECTIVENESS_CHECK && to == ANALYZING) {
            return TransitionKind.REANALYZE;
        }
        if (from == EFFECTIVENESS_CHECK && to == ACTION_PLANNED) {
            return TransitionKind.REPLAN;
        }
        return TransitionKind.FORWARD;
    }

    /**
     * ตรวจว่าการย้ายต้องมีเหตุผลหรือไม่.
     *
     * @param kind ชนิดการย้าย
     * @return true ถ้าบังคับใส่เหตุผล
     */
    public static boolean requiresReason(TransitionKind kind) {
        return switch (kind) {
            case REJECT, HOLD, REOPEN, REANALYZE, REPLAN -> true;
            case FORWARD, RESUME -> false;
        };
    }
}
