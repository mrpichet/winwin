package car.infrastructure.store;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JpaCarDataRepository extends JpaRepository<JpaCarEntity, String> {
    java.util.List<JpaCarEntity> findAllByOrderByPositionAsc();

    @Query("select coalesce(max(c.position), -1) from JpaCarEntity c")
    int lastPosition();

    @Query("""
            select case when count(c) > 0 then true else false end
            from JpaCarEntity c
            where c.normalizedCode = :normalizedCode
              and (:excludeId is null or c.id <> :excludeId)
            """)
    boolean existsByNormalizedCode(@Param("normalizedCode") String normalizedCode,
                                   @Param("excludeId") String excludeId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update JpaCarEntity c
            set c.carCode = :carCode, c.normalizedCode = :normalizedCode,
                c.version = :nextVersion, c.payload = :payload
            where c.id = :id and c.version = :expectedVersion
            """)
    int updateExpected(@Param("id") String id, @Param("carCode") String carCode,
                       @Param("normalizedCode") String normalizedCode, @Param("nextVersion") long nextVersion,
                       @Param("payload") String payload, @Param("expectedVersion") long expectedVersion);
}
