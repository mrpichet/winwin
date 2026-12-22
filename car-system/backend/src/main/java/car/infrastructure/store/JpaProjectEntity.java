package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "car_project")
public class JpaProjectEntity {
    @Id
    @Column(name = "code", length = 100)
    private String code;

    @Column(name = "name", nullable = false, length = 500)
    private String name;

    @Column(name = "active", nullable = false)
    private boolean active;

    @Column(name = "position", nullable = false)
    private int position;

    protected JpaProjectEntity() {
    }

    public JpaProjectEntity(String code, String name, boolean active, int position) {
        this.code = code;
        this.name = name;
        this.active = active;
        this.position = position;
    }

    public String getCode() { return code; }
    public String getName() { return name; }
    public boolean isActive() { return active; }
    public int getPosition() { return position; }
}
