package car.infrastructure.store;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JpaSettingsDataRepository extends JpaRepository<JpaSettingsEntity, Integer> {
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update JpaSettingsEntity s
            set s.version = :nextVersion, s.payload = :payload
            where s.id = 1 and s.version = :expectedVersion
            """)
    int updateExpected(@Param("nextVersion") long nextVersion, @Param("payload") String payload,
                       @Param("expectedVersion") long expectedVersion);
}
