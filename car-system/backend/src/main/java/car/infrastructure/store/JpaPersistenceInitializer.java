package car.infrastructure.store;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(2)
public class JpaPersistenceInitializer implements ApplicationRunner {
    private final JpaSnapshotMigrationService migration;

    public JpaPersistenceInitializer(JpaSnapshotMigrationService migration) {
        this.migration = migration;
    }

    @Override
    public void run(ApplicationArguments args) {
        migration.migrateIfNeeded();
    }
}
