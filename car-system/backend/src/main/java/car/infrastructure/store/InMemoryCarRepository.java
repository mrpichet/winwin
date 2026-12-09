package car.infrastructure.store;

import car.application.port.AuditLogRepository;
import car.application.port.CarRepository;
import car.application.port.DataAdminPort;
import car.application.port.FlowRepository;
import car.application.port.ProblemRecordRepository;
import car.application.port.SettingsRepository;
import car.domain.error.VersionConflictException;
import car.domain.flow.CarFlow;
import car.domain.flow.ProblemRecord;
import car.domain.model.AuditEntry;
import car.domain.model.Car;
import car.domain.model.Settings;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Supplier;
import java.util.logging.Logger;
import car.domain.error.NotFoundException;

/**
 * In-memory store ของ CAR, การตั้งค่า และ AuditLog พร้อม snapshot เป็นไฟล์ JSON (Jackson).
 * <ul>
 *   <li>Thread-safe ด้วย {@link ReentrantReadWriteLock}: อ่านพร้อมกันได้ เขียนทีละรายการ</li>
 *   <li>Optimistic concurrency: version ต้องตรงจึงบันทึกได้ ไม่เช่นนั้นโยน {@link VersionConflictException}</li>
 *   <li>คืน/รับ "สำเนาเชิงลึก" เสมอ ป้องกันการแก้ข้อมูลในหน่วยความจำโดยไม่ผ่าน repository</li>
 *   <li>ทุกการเขียนบันทึกไฟล์แบบ atomic และสำรองไฟล์เดิม ถ้าบันทึกไฟล์ไม่สำเร็จจะคืนค่าข้อมูลในหน่วยความจำ</li>
 * </ul>
 * <p>การเปลี่ยนเป็น Database จริง: implement {@link CarRepository}, {@link SettingsRepository},
 * {@link AuditLogRepository} ด้วย JDBC/JPA แล้วเปลี่ยน bean ใน car.api โดยชั้น Application ไม่ต้องแก้</p>
 */
public class InMemoryCarRepository implements CarRepository, SettingsRepository, AuditLogRepository, DataAdminPort,
        FlowRepository, ProblemRecordRepository {

    private static final Logger LOG = Logger.getLogger(InMemoryCarRepository.class.getName());

    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private final Map<String, Car> cars = new LinkedHashMap<>();
    private final List<AuditEntry> auditLog = new ArrayList<>();
    private final Map<String, CarFlow> flows = new LinkedHashMap<>();
    private final List<ProblemRecord> problemRecords = new ArrayList<>();
    private Settings settings;

    private final SnapshotStorage file;
    private final JsonMapper mapper;
    private final Supplier<Snapshot> seed;
    private final Clock clock;
    private final RelationalFlowRepository relationalFlows;

    /**
     * สร้าง store: โหลดไฟล์ (migrate ถ้าเป็นเวอร์ชันเก่า) หรือใช้ seed data ถ้ายังไม่มีไฟล์.
     *
     * @param file   ตัวจัดการไฟล์ (null = ไม่บันทึกไฟล์ ใช้ในเทสต์)
     * @param mapper JsonMapper สำหรับทำสำเนาเชิงลึก
     * @param seed   ตัวสร้าง seed data
     * @param clock  นาฬิกา
     */
    public InMemoryCarRepository(SnapshotStorage file, JsonMapper mapper, Supplier<Snapshot> seed, Clock clock) {
        this(file, mapper, seed, clock, null);
    }

    public InMemoryCarRepository(SnapshotStorage file, JsonMapper mapper, Supplier<Snapshot> seed, Clock clock,
                                 RelationalFlowRepository relationalFlows) {
        this.file = file;
        this.mapper = mapper;
        this.seed = seed;
        this.clock = clock;
        this.relationalFlows = relationalFlows;
        // Step 1: โหลดจากไฟล์ถ้ามี ไม่เช่นนั้นใช้ seed
        Optional<SnapshotFile.Loaded> loaded = file == null ? Optional.empty() : file.read();
        load(loaded.map(SnapshotFile.Loaded::snapshot).orElseGet(seed));
        // Step 2: ถ้าเพิ่งสร้างหรือเพิ่ง migrate ให้บันทึกเป็นเวอร์ชันปัจจุบัน (ไฟล์เดิมถูกสำรองไว้แล้ว)
        if (file != null && (loaded.isEmpty() || loaded.get().migrated())) {
            persist();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // CarRepository
    // ------------------------------------------------------------------------------------------------

    /**
     * {@inheritDoc}
     *
     * @param id รหัส CAR
     * @return สำเนา CAR
     */
    @Override
    public Optional<Car> findById(String id) {
        lock.readLock().lock();
        try {
            return Optional.ofNullable(cars.get(id)).map(this::copy);
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @return สำเนา CAR ทั้งหมด
     */
    @Override
    public List<Car> findAll() {
        lock.readLock().lock();
        try {
            return cars.values().stream().map(this::copy).toList();
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @param car CAR ใหม่
     * @return สำเนาที่บันทึกแล้ว
     */
    @Override
    public Car insert(Car car) {
        lock.writeLock().lock();
        try {
            // Step 1: ห้ามรหัสซ้ำ
            if (cars.containsKey(car.getId())) {
                throw new IllegalStateException("CAR id ซ้ำ: " + car.getId());
            }
            // Step 2: เก็บสำเนา version 1 แล้วบันทึกไฟล์ (ย้อนกลับถ้าบันทึกไม่ได้)
            Car stored = copy(car);
            stored.setVersion(1);
            cars.put(stored.getId(), stored);
            try {
                persist();
            } catch (RuntimeException e) {
                cars.remove(stored.getId());
                throw e;
            }
            return copy(stored);
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @param car             CAR ที่แก้แล้ว
     * @param expectedVersion เวอร์ชันที่อ่านมา
     * @return สำเนาที่บันทึกแล้ว
     */
    @Override
    public Car update(Car car, long expectedVersion) {
        lock.writeLock().lock();
        try {
            // Step 1: ตรวจ version ภายใต้ write lock (ป้องกันการเขียนทับกัน)
            Car current = cars.get(car.getId());
            if (current == null) {
                throw new NotFoundException("ไม่พบ CAR รหัส " + car.getId());
            }
            if (current.getVersion() != expectedVersion) {
                throw new VersionConflictException(expectedVersion, current.getVersion());
            }
            // Step 2: เพิ่ม version แล้วเก็บสำเนา
            Car stored = copy(car);
            stored.setVersion(expectedVersion + 1);
            cars.put(stored.getId(), stored);
            // Step 3: บันทึกไฟล์ ถ้าไม่สำเร็จคืนค่าเดิม
            try {
                persist();
            } catch (RuntimeException e) {
                cars.put(current.getId(), current);
                throw e;
            }
            return copy(stored);
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @param carCode   CAR Code
     * @param excludeId รหัสที่ไม่นับ
     * @return true ถ้าซ้ำ
     */
    @Override
    public boolean existsByCode(String carCode, String excludeId) {
        String key = carCode == null ? "" : carCode.trim().toLowerCase(Locale.ROOT);
        lock.readLock().lock();
        try {
            return cars.values().stream().anyMatch(c -> !c.getId().equals(excludeId) && c.getCarCode() != null
                    && c.getCarCode().trim().toLowerCase(Locale.ROOT).equals(key));
        } finally {
            lock.readLock().unlock();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // SettingsRepository
    // ------------------------------------------------------------------------------------------------

    /**
     * {@inheritDoc}
     *
     * @return สำเนาการตั้งค่า
     */
    @Override
    public Settings load() {
        lock.readLock().lock();
        try {
            return deepCopy(settings, Settings.class);
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @param updated         การตั้งค่าที่แก้แล้ว
     * @param expectedVersion เวอร์ชันที่อ่านมา
     * @return สำเนาที่บันทึกแล้ว
     */
    @Override
    public Settings save(Settings updated, long expectedVersion) {
        lock.writeLock().lock();
        try {
            // Step 1: ตรวจ version
            if (settings.getVersion() != expectedVersion) {
                throw new VersionConflictException(expectedVersion, settings.getVersion());
            }
            // Step 2: เก็บสำเนาและบันทึกไฟล์ (ย้อนกลับถ้าไม่สำเร็จ)
            Settings previous = settings;
            Settings stored = deepCopy(updated, Settings.class);
            stored.setVersion(expectedVersion + 1);
            settings = stored;
            try {
                persist();
            } catch (RuntimeException e) {
                settings = previous;
                throw e;
            }
            return deepCopy(stored, Settings.class);
        } finally {
            lock.writeLock().unlock();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // AuditLogRepository
    // ------------------------------------------------------------------------------------------------

    /**
     * {@inheritDoc}
     *
     * @param entry บันทึก
     */
    @Override
    public void append(AuditEntry entry) {
        lock.writeLock().lock();
        try {
            auditLog.add(entry);
            try {
                persist();
            } catch (RuntimeException e) {
                auditLog.removeLast();
                throw e;
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @param carId รหัส CAR
     * @return บันทึกของ CAR
     */
    @Override
    public List<AuditEntry> findByCar(String carId) {
        lock.readLock().lock();
        try {
            return auditLog.stream().filter(a -> carId.equals(a.carId())).sorted(Comparator.comparing(AuditEntry::at)).toList();
        } finally {
            lock.readLock().unlock();
        }
    }

    /**
     * {@inheritDoc}
     *
     * @param limit จำนวนสูงสุด
     * @return บันทึกล่าสุด
     */
    @Override
    public List<AuditEntry> recent(int limit) {
        lock.readLock().lock();
        try {
            return auditLog.stream().sorted(Comparator.comparing(AuditEntry::at).reversed()).limit(limit).toList();
        } finally {
            lock.readLock().unlock();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // FlowRepository (CarFlow เป็น immutable record จึงไม่ต้องทำสำเนาลึก)
    // ------------------------------------------------------------------------------------------------

    @Override
    public Optional<CarFlow> findFlow(String id) {
        lock.readLock().lock();
        try {
            return Optional.ofNullable(flows.get(id));
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public List<CarFlow> findAllFlows() {
        lock.readLock().lock();
        try {
            return List.copyOf(flows.values());
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public CarFlow insertFlow(CarFlow flow) {
        lock.writeLock().lock();
        try {
            // Step 1: ห้ามรหัสหรือ code ซ้ำ
            if (flows.containsKey(flow.id()) || flows.values().stream().anyMatch(f -> f.code().equals(flow.code()))) {
                throw new VersionConflictException(0, 1);
            }
            // Step 2: version 1 แล้วบันทึกไฟล์ (ย้อนกลับถ้าบันทึกไม่ได้)
            CarFlow stored = flow.toBuilder().version(1).build();
            flows.put(stored.id(), stored);
            try {
                persist();
            } catch (RuntimeException e) {
                flows.remove(stored.id());
                throw e;
            }
            return stored;
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public CarFlow updateFlow(CarFlow flow, long expectedVersion) {
        lock.writeLock().lock();
        try {
            // Step 1: ตรวจ version ภายใต้ write lock
            CarFlow current = flows.get(flow.id());
            if (current == null) {
                throw new NotFoundException("ไม่พบ CAR Flow รหัส " + flow.id());
            }
            if (current.version() != expectedVersion) {
                throw new VersionConflictException(expectedVersion, current.version());
            }
            // Step 2: เพิ่ม version แล้วบันทึกไฟล์ (คืนค่าเดิมถ้าไม่สำเร็จ)
            CarFlow stored = flow.toBuilder().version(expectedVersion + 1).build();
            flows.put(stored.id(), stored);
            try {
                persist();
            } catch (RuntimeException e) {
                flows.put(current.id(), current);
                throw e;
            }
            return stored;
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public void deleteFlow(String id, long expectedVersion) {
        lock.writeLock().lock();
        try {
            CarFlow current = flows.get(id);
            if (current == null) {
                throw new NotFoundException("ไม่พบ CAR Flow รหัส " + id);
            }
            if (current.version() != expectedVersion) {
                throw new VersionConflictException(expectedVersion, current.version());
            }
            flows.remove(id);
            try {
                persist();
            } catch (RuntimeException e) {
                flows.put(id, current);
                throw e;
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // ProblemRecordRepository
    // ------------------------------------------------------------------------------------------------

    @Override
    public List<ProblemRecord> findAllProblemRecords() {
        lock.readLock().lock();
        try {
            return List.copyOf(problemRecords);
        } finally {
            lock.readLock().unlock();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // DataAdminPort
    // ------------------------------------------------------------------------------------------------

    /**
     * {@inheritDoc}
     *
     * @return ชื่อไฟล์สำรอง
     */
    @Override
    public String resetToSeed() {
        lock.writeLock().lock();
        try {
            // Step 1: สำรองไฟล์ปัจจุบันก่อนเสมอ
            String backup = file == null ? null : file.backup("before-reset");
            // Step 2: แทนที่ด้วย seed แล้วบันทึก
            Snapshot seedSnapshot = seed.get();
            load(seedSnapshot);
            persist();
            if (relationalFlows != null) {
                relationalFlows.replaceAllFlows(seedSnapshot.flows());
            }
            LOG.info(() -> "Reset to seed data (backup: " + backup + ")");
            return backup;
        } finally {
            lock.writeLock().unlock();
        }
    }

    // ------------------------------------------------------------------------------------------------
    // ภายใน
    // ------------------------------------------------------------------------------------------------

    /**
     * โหลด snapshot เข้าหน่วยความจำ (เรียกภายใต้ write lock หรือใน constructor).
     *
     * @param s snapshot
     */
    private void load(Snapshot s) {
        cars.clear();
        auditLog.clear();
        flows.clear();
        problemRecords.clear();
        s.flows().forEach(f -> flows.put(f.id(), f));
        problemRecords.addAll(s.problemRecords());
        s.cars().forEach(c -> cars.put(c.getId(), copy(c)));
        auditLog.addAll(s.auditLog());
        settings = deepCopy(s.settings(), Settings.class);
    }

    /**
     * บันทึกสถานะทั้งหมดเป็นไฟล์ (เรียกภายใต้ write lock).
     */
    private void persist() {
        if (file == null) {
            return;
        }
        file.write(new Snapshot(Snapshot.CURRENT_SCHEMA_VERSION, OffsetDateTime.now(clock), settings,
                new ArrayList<>(cars.values()), auditLog, new ArrayList<>(flows.values()), problemRecords));
    }

    /**
     * สำเนาเชิงลึกของ CAR.
     *
     * @param c CAR
     * @return สำเนา
     */
    private Car copy(Car c) {
        return deepCopy(c, Car.class);
    }

    /**
     * สำเนาเชิงลึกผ่าน JSON (ปลอดภัยและครอบคลุมทุกฟิลด์โดยไม่ต้องเขียน copy constructor).
     *
     * @param value ค่า
     * @param type  ชนิด
     * @param <T>   ชนิด
     * @return สำเนา
     */
    private <T> T deepCopy(T value, Class<T> type) {
        return value == null ? null : mapper.readValue(mapper.writeValueAsBytes(value), type);
    }
}
