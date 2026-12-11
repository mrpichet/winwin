package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "car_record")
public class JpaCarEntity {
    @Id
    @Column(name = "id", length = 100)
    private String id;

    @Column(name = "position", nullable = false)
    private int position;

    @Column(name = "car_code", nullable = false, length = 100)
    private String carCode;

    @Column(name = "normalized_code", nullable = false, length = 100)
    private String normalizedCode;

    @Column(name = "version", nullable = false)
    private long version;

    @Column(name = "payload", nullable = false, columnDefinition = "nvarchar(max)")
    private String payload;

    protected JpaCarEntity() {
    }

    public JpaCarEntity(String id, int position, String carCode, String normalizedCode, long version, String payload) {
        this.id = id;
        this.position = position;
        this.carCode = carCode;
        this.normalizedCode = normalizedCode;
        this.version = version;
        this.payload = payload;
    }

    public String getId() { return id; }
    public int getPosition() { return position; }
    public String getCarCode() { return carCode; }
    public String getNormalizedCode() { return normalizedCode; }
    public long getVersion() { return version; }
    public String getPayload() { return payload; }
}
