package car.infrastructure.store;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JpaAuditDataRepository extends JpaRepository<JpaAuditEntryEntity, String> {
    List<JpaAuditEntryEntity> findByCarIdOrderByAtAscIdAsc(String carId);
    List<JpaAuditEntryEntity> findAllByOrderByAtDescIdDesc(Pageable pageable);
}
