package car.infrastructure.store;

import org.springframework.data.jpa.repository.JpaRepository;

public interface JpaMigrationDataRepository extends JpaRepository<JpaMigrationEntity, String> {
}
