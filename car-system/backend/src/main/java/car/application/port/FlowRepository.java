package car.application.port;

import car.domain.flow.CarFlow;

import java.util.List;
import java.util.Optional;

/**
 * ที่เก็บ CAR Flow (optimistic locking ด้วย version).
 */
public interface FlowRepository {

    /**
     * ค้นหาตามรหัส.
     *
     * @param id รหัส
     * @return CAR Flow ถ้ามี
     */
    Optional<CarFlow> findFlow(String id);

    /**
     * ทั้งหมด.
     *
     * @return รายการ
     */
    List<CarFlow> findAllFlows();

    /**
     * เพิ่มใหม่ (version เริ่มที่ 1).
     *
     * @param flow CAR Flow
     * @return ค่าที่บันทึก
     */
    CarFlow insertFlow(CarFlow flow);

    /**
     * บันทึกการแก้ไข.
     *
     * @param flow            ค่าใหม่
     * @param expectedVersion version ที่ผู้ใช้เห็น
     * @return ค่าที่บันทึก (version + 1)
     * @throws car.domain.error.VersionConflictException เมื่อ version ไม่ตรง
     */
    CarFlow updateFlow(CarFlow flow, long expectedVersion);

    /**
     * ลบ CAR Flow หลังตรวจ version ที่ผู้ใช้เห็น.
     *
     * @param id รหัส flow
     * @param expectedVersion version ที่ผู้ใช้เห็น
     */
    void deleteFlow(String id, long expectedVersion);
}
