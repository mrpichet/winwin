package car.infrastructure.store;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;

@Entity
@Table(name = "problem_record")
public class JpaProblemRecordEntity {
    @Id
    @Column(name = "id", length = 100)
    private String id;

    @Column(name = "position", nullable = false)
    private int position;

    @Column(name = "name", nullable = false, length = 500)
    private String name;

    @Column(name = "category", length = 500)
    private String category;

    @Column(name = "project_code", nullable = false, length = 100)
    private String projectCode;

    @Column(name = "description", columnDefinition = "nvarchar(max)")
    private String description;

    @Column(name = "frequency", nullable = false)
    private int frequency;

    @Column(name = "weight", nullable = false)
    private double weight;

    @Column(name = "occurred_on")
    private LocalDate occurredOn;

    protected JpaProblemRecordEntity() {
    }

    public JpaProblemRecordEntity(String id, int position, String name, String category, String projectCode,
                                  String description, int frequency, double weight, LocalDate occurredOn) {
        this.id = id;
        this.position = position;
        this.name = name;
        this.category = category;
        this.projectCode = projectCode;
        this.description = description;
        this.frequency = frequency;
        this.weight = weight;
        this.occurredOn = occurredOn;
    }

    public String getId() { return id; }
    public int getPosition() { return position; }
    public String getName() { return name; }
    public String getCategory() { return category; }
    public String getProjectCode() { return projectCode; }
    public String getDescription() { return description; }
    public int getFrequency() { return frequency; }
    public double getWeight() { return weight; }
    public LocalDate getOccurredOn() { return occurredOn; }
}
