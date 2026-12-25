package car.infrastructure.store;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JpaProjectDataRepository extends JpaRepository<JpaProjectEntity, String> {
    List<JpaProjectEntity> findAllByOrderByPositionAscCodeAsc();
}
