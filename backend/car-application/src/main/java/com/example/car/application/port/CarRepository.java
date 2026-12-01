package com.example.car.application.port;

import com.example.car.domain.model.Car;

import java.util.List;
import java.util.Optional;

/**
 * Port สำหรับเก็บ CAR (implementation ปัจจุบันคือ InMemoryCarRepository + JSON snapshot
 * เปลี่ยนเป็น Database จริงได้โดย implement interface นี้ใหม่).
 * <p>ทุกเมธอดคืน "สำเนา" ของข้อมูล เพื่อให้การแก้ไขต้องผ่าน {@link #update(Car, long)} เท่านั้น</p>
 */
public interface CarRepository {

    /**
     * หา CAR จากรหัส.
     *
     * @param id รหัส CAR
     * @return สำเนา CAR (ถ้าพบ)
     */
    Optional<Car> findById(String id);

    /**
     * คืน CAR ทั้งหมด (สำเนา) สำหรับ query service.
     *
     * @return รายการ CAR
     */
    List<Car> findAll();

    /**
     * เพิ่ม CAR ใหม่ (version เริ่มที่ 1).
     *
     * @param car CAR ใหม่
     * @return สำเนา CAR ที่บันทึกแล้ว
     */
    Car insert(Car car);

    /**
     * บันทึกการแก้ไขแบบ optimistic concurrency: version ต้องตรงกับที่เก็บอยู่ ไม่เช่นนั้นโยน
     * {@link com.example.car.domain.error.VersionConflictException}.
     *
     * @param car             CAR ที่แก้แล้ว
     * @param expectedVersion เวอร์ชันที่ผู้เรียกอ่านมา
     * @return สำเนา CAR ที่บันทึกแล้ว (version + 1)
     */
    Car update(Car car, long expectedVersion);

    /**
     * ตรวจว่ามี CAR Code นี้อยู่แล้วหรือไม่ (ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่างหัวท้าย).
     *
     * @param carCode   CAR Code
     * @param excludeId รหัส CAR ที่ไม่ต้องนับ (ตอนแก้ไขตัวเอง) อาจเป็น null
     * @return true ถ้าซ้ำ
     */
    boolean existsByCode(String carCode, String excludeId);
}
