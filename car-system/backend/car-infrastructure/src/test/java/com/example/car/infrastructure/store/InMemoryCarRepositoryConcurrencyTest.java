package com.example.car.infrastructure.store;

import com.example.car.domain.error.VersionConflictException;
import com.example.car.domain.model.Car;
import com.example.car.infrastructure.seed.SeedData;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * ทดสอบ optimistic concurrency และการแยกสำเนาของ repository ในหน่วยความจำ.
 */
class InMemoryCarRepositoryConcurrencyTest {

    private final Clock clock = Clock.systemDefaultZone();

    /**
     * สร้าง repository แบบไม่มีไฟล์.
     *
     * @return repository
     */
    private InMemoryCarRepository repo() {
        // Step 1: ไม่เขียนไฟล์ (file = null)
        return new InMemoryCarRepository(null, JsonMappers.snapshotMapper(), new SeedData(clock), clock);
    }

    /**
     * หลายเธรดแก้ไขเวอร์ชันเดียวกันพร้อมกัน: สำเร็จเพียงหนึ่ง ที่เหลือได้ VersionConflict.
     *
     * @throws Exception เมื่อเธรดผิดพลาด
     */
    @Test
    @DisplayName("แก้ไขพร้อมกัน 16 เธรด: สำเร็จ 1 ที่เหลือ 409")
    void onlyOneConcurrentWriterWins() throws Exception {
        // Step 1: ทุกเธรดอ่านเวอร์ชันเดียวกัน
        InMemoryCarRepository repo = repo();
        long v = repo.findById("car-0001").orElseThrow().getVersion();
        int threads = 16;
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger ok = new AtomicInteger();
        AtomicInteger conflicts = new AtomicInteger();
        // Step 2: เริ่มพร้อมกัน
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Future<?>> fs = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                int n = i;
                fs.add(pool.submit(() -> {
                    Car c = repo.findById("car-0001").orElseThrow();
                    c.setLessonsLearned("writer " + n);
                    start.await();
                    try {
                        repo.update(c, v);
                        ok.incrementAndGet();
                    } catch (VersionConflictException e) {
                        conflicts.incrementAndGet();
                    }
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> f : fs) {
                f.get();
            }
        }
        // Step 3: ตรวจผล
        assertEquals(1, ok.get());
        assertEquals(threads - 1, conflicts.get());
        assertEquals(v + 1, repo.findById("car-0001").orElseThrow().getVersion());
    }

    /**
     * เวอร์ชันเก่าถูกปฏิเสธพร้อมแจ้งเวอร์ชันปัจจุบัน.
     */
    @Test
    @DisplayName("เวอร์ชันเก่า: VersionConflict พร้อม currentVersion")
    void staleVersion() {
        // Step 1: แก้หนึ่งครั้ง
        InMemoryCarRepository repo = repo();
        Car c = repo.findById("car-0002").orElseThrow();
        long v = c.getVersion();
        repo.update(c, v);
        // Step 2: ใช้เวอร์ชันเดิมอีกครั้ง
        VersionConflictException ex = assertThrows(VersionConflictException.class, () -> repo.update(c, v));
        assertEquals(v + 1, ex.currentVersion());
    }

    /**
     * ค่าที่อ่านออกไปเป็นสำเนา แก้ไขแล้วไม่กระทบข้อมูลภายในจนกว่าจะ update.
     */
    @Test
    @DisplayName("findById คืนสำเนา (deep copy)")
    void returnsCopies() {
        // Step 1: อ่านสองครั้ง
        InMemoryCarRepository repo = repo();
        Car a = repo.findById("car-0001").orElseThrow();
        a.setCarName("แก้ในสำเนา");
        Car b = repo.findById("car-0001").orElseThrow();
        // Step 2: ไม่กระทบกัน
        assertNotSame(a, b);
        assertEquals("CAR of Review Effectiveness PPB#5", b.getCarName());
    }
}
