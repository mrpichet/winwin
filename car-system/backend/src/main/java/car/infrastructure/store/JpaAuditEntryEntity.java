package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.OffsetDateTime;

@Entity
@Table(name = "car_audit_log")
public class JpaAuditEntryEntity {
    @Id
    @Column(name = "id", length = 100)
    private String id;

    @Column(name = "occurred_at", nullable = false)
    private OffsetDateTime at;

    @Column(name = "actor_id", nullable = false, length = 100)
    private String actorId;

    @Column(name = "actor_name", nullable = false, length = 200)
    private String actorName;

    @Column(name = "channel", nullable = false, length = 30)
    private String channel;

    @Column(name = "on_behalf_of", length = 100)
    private String onBehalfOf;

    @Column(name = "car_id", length = 100)
    private String carId;

    @Column(name = "car_code", length = 100)
    private String carCode;

    @Column(name = "action", nullable = false, length = 100)
    private String action;

    @Column(name = "detail", columnDefinition = "nvarchar(max)")
    private String detail;

    protected JpaAuditEntryEntity() {
    }

    public JpaAuditEntryEntity(String id, OffsetDateTime at, String actorId, String actorName, String channel,
                               String onBehalfOf, String carId, String carCode, String action, String detail) {
        this.id = id;
        this.at = at;
        this.actorId = actorId;
        this.actorName = actorName;
        this.channel = channel;
        this.onBehalfOf = onBehalfOf;
        this.carId = carId;
        this.carCode = carCode;
        this.action = action;
        this.detail = detail;
    }

    public String getId() { return id; }
    public OffsetDateTime getAt() { return at; }
    public String getActorId() { return actorId; }
    public String getActorName() { return actorName; }
    public String getChannel() { return channel; }
    public String getOnBehalfOf() { return onBehalfOf; }
    public String getCarId() { return carId; }
    public String getCarCode() { return carCode; }
    public String getAction() { return action; }
    public String getDetail() { return detail; }
}
