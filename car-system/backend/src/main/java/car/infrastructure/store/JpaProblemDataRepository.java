package car.infrastructure.store;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JpaProblemDataRepository extends JpaRepository<JpaProblemRecordEntity, String> {
    List<JpaProblemRecordEntity> findAllByOrderByPositionAsc();
}
