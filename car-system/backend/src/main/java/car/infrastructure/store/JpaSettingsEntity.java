package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "car_settings")
public class JpaSettingsEntity {
    @Id
    @Column(name = "id")
    private int id;

    @Column(name = "version", nullable = false)
    private long version;

    @Column(name = "payload", nullable = false, columnDefinition = "nvarchar(max)")
    private String payload;

    protected JpaSettingsEntity() {
    }

    public JpaSettingsEntity(int id, long version, String payload) {
        this.id = id;
        this.version = version;
        this.payload = payload;
    }

    public int getId() { return id; }
    public long getVersion() { return version; }
    public String getPayload() { return payload; }
}
