package car.infrastructure.store;

import car.application.port.AuditLogRepository;
import car.application.port.CarRepository;
import car.application.port.ProblemRecordRepository;
import car.application.port.SettingsRepository;
import car.domain.error.NotFoundException;
import car.domain.error.VersionConflictException;
import car.domain.flow.ProblemRecord;
import car.domain.model.AuditEntry;
import car.domain.model.Car;
import car.domain.model.Channel;
import car.domain.model.Settings;
import jakarta.persistence.EntityManager;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Repository
public class JpaBusinessRepository implements CarRepository, SettingsRepository, AuditLogRepository,
        ProblemRecordRepository {
    private static final int SETTINGS_ID = 1;

    private final JpaCarDataRepository cars;
    private final JpaSettingsDataRepository settings;
    private final JpaAuditDataRepository audit;
    private final JpaProblemDataRepository problems;
    private final JsonMapper mapper;
    private final Clock clock;
    private final EntityManager entityManager;

    public JpaBusinessRepository(JpaCarDataRepository cars, JpaSettingsDataRepository settings,
                                 JpaAuditDataRepository audit, JpaProblemDataRepository problems, Clock clock,
                                 EntityManager entityManager) {
        this.cars = cars;
        this.settings = settings;
        this.audit = audit;
        this.problems = problems;
        this.mapper = JsonMappers.snapshotMapper();
        this.clock = clock;
        this.entityManager = entityManager;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Car> findById(String id) {
        return cars.findById(id).map(this::toCar);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Car> findAll() {
        return cars.findAllByOrderByPositionAsc().stream().map(this::toCar).toList();
    }

    @Override
    @Transactional
    public Car insert(Car car) {
        if (cars.existsById(car.getId())) {
            throw new IllegalStateException("CAR id ซ้ำ: " + car.getId());
        }
        Car stored = copy(car);
        stored.setVersion(1);
        cars.saveAndFlush(new JpaCarEntity(stored.getId(), cars.lastPosition() + 1, stored.getCarCode(),
                normalizedCode(stored.getCarCode()), stored.getVersion(), mapper.writeValueAsString(stored)));
        return copy(stored);
    }

    @Override
    @Transactional
    public Car update(Car car, long expectedVersion) {
        JpaCarEntity current = cars.findById(car.getId())
                .orElseThrow(() -> new NotFoundException("ไม่พบ CAR รหัส " + car.getId()));
        if (current.getVersion() != expectedVersion) {
            throw new VersionConflictException(expectedVersion, current.getVersion());
        }
        Car stored = copy(car);
        stored.setVersion(expectedVersion + 1);
        int updated = cars.updateExpected(stored.getId(), stored.getCarCode(), normalizedCode(stored.getCarCode()),
                stored.getVersion(), mapper.writeValueAsString(stored), expectedVersion);
        if (updated == 0) {
            long actual = cars.findById(stored.getId()).map(JpaCarEntity::getVersion)
                    .orElseThrow(() -> new NotFoundException("ไม่พบ CAR รหัส " + stored.getId()));
            throw new VersionConflictException(expectedVersion, actual);
        }
        return copy(stored);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean existsByCode(String carCode, String excludeId) {
        return cars.existsByNormalizedCode(normalizedCode(carCode), excludeId);
    }

    @Override
    @Transactional(readOnly = true)
    public Settings load() {
        JpaSettingsEntity entity = settings.findById(SETTINGS_ID)
                .orElseThrow(() -> new IllegalStateException("System settings have not been initialized"));
        Settings result = mapper.readValue(entity.getPayload(), Settings.class);
        result.setVersion(entity.getVersion());
        return result;
    }

    @Override
    @Transactional
    public Settings save(Settings updated, long expectedVersion) {
        JpaSettingsEntity current = settings.findById(SETTINGS_ID)
                .orElseThrow(() -> new IllegalStateException("System settings have not been initialized"));
        if (current.getVersion() != expectedVersion) {
            throw new VersionConflictException(expectedVersion, current.getVersion());
        }
        Settings stored = copy(updated);
        stored.setVersion(expectedVersion + 1);
        int count = settings.updateExpected(stored.getVersion(), mapper.writeValueAsString(stored), expectedVersion);
        if (count == 0) {
            long actual = settings.findById(SETTINGS_ID).orElseThrow().getVersion();
            throw new VersionConflictException(expectedVersion, actual);
        }
        return copy(stored);
    }

    @Override
    @Transactional
    public void append(AuditEntry entry) {
        audit.saveAndFlush(toEntity(entry));
    }

    @Override
    @Transactional(readOnly = true)
    public List<AuditEntry> findByCar(String carId) {
        return audit.findByCarIdOrderByAtAscIdAsc(carId).stream().map(JpaBusinessRepository::toAuditEntry).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AuditEntry> recent(int limit) {
        if (limit == 0) {
            return List.of();
        }
        return audit.findAllByOrderByAtDescIdDesc(PageRequest.of(0, limit))
                .stream().map(JpaBusinessRepository::toAuditEntry).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProblemRecord> findAllProblemRecords() {
        return problems.findAllByOrderByPositionAsc().stream().map(JpaBusinessRepository::toProblemRecord).toList();
    }

    @Transactional(readOnly = true)
    public boolean isEmpty() {
        return cars.count() == 0 && settings.count() == 0 && audit.count() == 0 && problems.count() == 0;
    }

    @Transactional
    public int importSnapshotData(Snapshot snapshot) {
        if (!isEmpty()) {
            throw new IllegalStateException("Cannot import snapshot because JPA business tables are not empty");
        }
        if (snapshot.settings() != null) {
            Settings importedSettings = copy(snapshot.settings());
            settings.save(new JpaSettingsEntity(SETTINGS_ID, importedSettings.getVersion(),
                    mapper.writeValueAsString(importedSettings)));
        }
        int imported = 0;
        int carPosition = 0;
        for (Car car : snapshot.cars()) {
            Car importedCar = copy(car);
            cars.save(new JpaCarEntity(importedCar.getId(), carPosition++, importedCar.getCarCode(),
                    normalizedCode(importedCar.getCarCode()), importedCar.getVersion(),
                    mapper.writeValueAsString(importedCar)));
            imported++;
        }
        for (AuditEntry entry : snapshot.auditLog()) {
            audit.save(toEntity(entry));
            imported++;
        }
        int position = 0;
        for (ProblemRecord problem : snapshot.problemRecords()) {
            problems.save(toEntity(problem, position++));
            imported++;
        }
        cars.flush();
        settings.flush();
        audit.flush();
        problems.flush();
        return imported;
    }

    @Transactional
    public void clearBusinessData() {
        problems.deleteAllInBatch();
        audit.deleteAllInBatch();
        cars.deleteAllInBatch();
        settings.deleteAllInBatch();
        entityManager.clear();
    }

    @Transactional(readOnly = true)
    public Snapshot snapshot(List<car.domain.flow.CarFlow> flows) {
        List<Car> allCars = findAll();
        Settings allSettings = settings.findById(SETTINGS_ID)
                .map(entity -> {
                    Settings result = mapper.readValue(entity.getPayload(), Settings.class);
                    result.setVersion(entity.getVersion());
                    return result;
                })
                .orElse(null);
        List<AuditEntry> allAudit = audit.findAll().stream()
                .sorted(java.util.Comparator.comparing(JpaAuditEntryEntity::getAt)
                        .thenComparing(JpaAuditEntryEntity::getId))
                .map(JpaBusinessRepository::toAuditEntry).toList();
        List<ProblemRecord> allProblems = findAllProblemRecords();
        return new Snapshot(Snapshot.CURRENT_SCHEMA_VERSION, OffsetDateTime.now(clock), allSettings,
                allCars, allAudit, flows, allProblems);
    }

    private Car toCar(JpaCarEntity entity) {
        Car result = mapper.readValue(entity.getPayload(), Car.class);
        result.setVersion(entity.getVersion());
        return result;
    }

    private Car copy(Car car) {
        return mapper.readValue(mapper.writeValueAsBytes(car), Car.class);
    }

    private Settings copy(Settings value) {
        return mapper.readValue(mapper.writeValueAsBytes(value), Settings.class);
    }

    private static String normalizedCode(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    private static JpaAuditEntryEntity toEntity(AuditEntry entry) {
        return new JpaAuditEntryEntity(entry.id(), entry.at(), entry.actorId(), entry.actorName(),
                entry.channel().name(), entry.onBehalfOf(), entry.carId(), entry.carCode(), entry.action(),
                entry.detail());
    }

    private static AuditEntry toAuditEntry(JpaAuditEntryEntity entity) {
        return new AuditEntry(entity.getId(), entity.getAt(), entity.getActorId(), entity.getActorName(),
                Channel.valueOf(entity.getChannel()), entity.getOnBehalfOf(), entity.getCarId(), entity.getCarCode(),
                entity.getAction(), entity.getDetail());
    }

    private static JpaProblemRecordEntity toEntity(ProblemRecord problem, int position) {
        return new JpaProblemRecordEntity(problem.id(), position, problem.name(), problem.category(),
                problem.projectCode(), problem.description(), problem.frequency(), problem.weight(),
                problem.occurredOn());
    }

    private static ProblemRecord toProblemRecord(JpaProblemRecordEntity entity) {
        return new ProblemRecord(entity.getId(), entity.getName(), entity.getCategory(), entity.getProjectCode(),
                entity.getDescription(), entity.getFrequency(), entity.getWeight(), entity.getOccurredOn());
    }
}
