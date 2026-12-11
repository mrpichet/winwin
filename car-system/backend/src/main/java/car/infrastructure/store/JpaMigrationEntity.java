package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.OffsetDateTime;

@Entity
@Table(name = "car_jpa_migration")
public class JpaMigrationEntity {
    @Id
    @Column(name = "migration_key", length = 100)
    private String migrationKey;

    @Column(name = "completed_at", nullable = false)
    private OffsetDateTime completedAt;

    @Column(name = "imported_records", nullable = false)
    private int importedRecords;

    protected JpaMigrationEntity() {
    }

    public JpaMigrationEntity(String migrationKey, OffsetDateTime completedAt, int importedRecords) {
        this.migrationKey = migrationKey;
        this.completedAt = completedAt;
        this.importedRecords = importedRecords;
    }

    public String getMigrationKey() { return migrationKey; }
    public OffsetDateTime getCompletedAt() { return completedAt; }
    public int getImportedRecords() { return importedRecords; }
}
