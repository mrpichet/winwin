package car.infrastructure.store;

import car.infrastructure.store.JpaFlowEntities.FlowHead;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface JpaFlowDataRepository extends JpaRepository<FlowHead, String> {
    List<FlowHead> findAllByOrderByCreatedAtAscIdAsc();

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update JpaFlowHead f
            set f.code = :code, f.title = :title, f.level = :level, f.scopeMode = :scopeMode,
                f.scopeFrom = :scopeFrom, f.scopeTo = :scopeTo, f.technique = :technique,
                f.actionsConfirmed = :actionsConfirmed, f.completedStep = :completedStep,
                f.version = :nextVersion, f.updatedAt = :updatedAt
            where f.id = :id and f.version = :expectedVersion
            """)
    int updateExpected(@Param("id") String id, @Param("code") String code, @Param("title") String title,
                       @Param("level") String level, @Param("scopeMode") String scopeMode,
                       @Param("scopeFrom") LocalDate scopeFrom, @Param("scopeTo") LocalDate scopeTo,
                       @Param("technique") String technique, @Param("actionsConfirmed") boolean actionsConfirmed,
                       @Param("completedStep") int completedStep, @Param("nextVersion") long nextVersion,
                       @Param("updatedAt") OffsetDateTime updatedAt,
                       @Param("expectedVersion") long expectedVersion);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update JpaFlowHead f set f.version = :nextVersion where f.id = :id and f.version = :expectedVersion")
    int reserveExpected(@Param("id") String id, @Param("nextVersion") long nextVersion,
                        @Param("expectedVersion") long expectedVersion);
}
