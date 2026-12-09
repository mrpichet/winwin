package car.infrastructure.store;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SnapshotJpaRepository extends JpaRepository<SnapshotRow, Long> { }
