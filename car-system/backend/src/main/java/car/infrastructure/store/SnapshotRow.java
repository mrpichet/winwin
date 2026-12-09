package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Nationalized;

@Entity
@Table(name = "car_snapshot")
public class SnapshotRow {
    @Id
    private Long id;

    @Nationalized
    @Column(name = "payload", nullable = false, columnDefinition = "nvarchar(max)")
    private String payload;

    protected SnapshotRow() { }

    public SnapshotRow(Long id, String payload) {
        this.id = id;
        this.payload = payload;
    }

    public Long getId() { return id; }
    public String getPayload() { return payload; }
    public void setPayload(String payload) { this.payload = payload; }
}
