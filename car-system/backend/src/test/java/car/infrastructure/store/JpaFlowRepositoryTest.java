package car.infrastructure.store;

import car.application.port.DataAdminPort;
import car.domain.error.VersionConflictException;
import car.domain.flow.CarFlow;
import car.domain.flow.ConfirmedCause;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
@ActiveProfiles("test")
class JpaFlowRepositoryTest {
    @Autowired private JpaFlowRepository repository;
    @Autowired private DataAdminPort dataAdmin;

    @BeforeEach
    void reset() {
        dataAdmin.resetToSeed();
    }

    @Test
    void updatePreservesRelationsAndRejectsStaleVersion() {
        CarFlow current = repository.findAllFlows().getFirst();
        CarFlow changed = current.toBuilder().title(current.title() + " JPA").build();

        CarFlow saved = repository.updateFlow(changed, current.version());
        CarFlow loaded = repository.findFlow(current.id()).orElseThrow();

        assertEquals(current.version() + 1, loaded.version());
        assertEquals(saved.groups(), loaded.groups());
        assertEquals(saved.rootCause(), loaded.rootCause());
        assertEquals(saved.actions(), loaded.actions());
        assertEquals(saved.effectiveness(), loaded.effectiveness());
        assertEquals(0, saved.problems().getFirst().weight().compareTo(loaded.problems().getFirst().weight()));
        assertThrows(VersionConflictException.class, () -> repository.updateFlow(changed, current.version()));
    }

    @Test
    void invalidRelationRollsBackHeadAndAllFlowDetails() {
        CarFlow current = repository.findAllFlows().getFirst();
        ConfirmedCause cause = current.causes().getFirst();
        ConfirmedCause invalid = new ConfirmedCause(cause.id(), cause.text(), cause.kind(), "missing-root-item");
        CarFlow changed = current.toBuilder().causes(List.of(invalid)).build();

        assertThrows(IllegalArgumentException.class,
                () -> repository.updateFlow(changed, current.version()));

        CarFlow loaded = repository.findFlow(current.id()).orElseThrow();
        assertEquals(current.version(), loaded.version());
        assertEquals(current.causes(), loaded.causes());
        assertEquals(current.groups(), loaded.groups());
    }
}
