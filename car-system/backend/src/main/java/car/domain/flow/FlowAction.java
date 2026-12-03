package car.domain.flow;

import java.time.LocalDate;
import java.util.List;

/**
 * มาตรการแก้ไข (ขั้นที่ 8).
 *
 * @param id       รหัส
 * @param title    ชื่อมาตรการ
 * @param details  รายละเอียด
 * @param ownerId  ผู้รับผิดชอบ
 * @param dueDate  กำหนดเสร็จ
 * @param causeIds สาเหตุที่มาตรการนี้แก้ (≥ 1)
 */
public record FlowAction(String id, String title, String details, String ownerId, LocalDate dueDate,
                         List<String> causeIds) {

    /**
     * ทำสำเนาแบบ immutable.
     */
    public FlowAction {
        causeIds = causeIds == null ? List.of() : List.copyOf(causeIds);
    }
}
