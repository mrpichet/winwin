package car.domain.flow;

/**
 * เทคนิคที่ใช้จัดลำดับความสำคัญของหมวดปัญหาในขั้นที่ 4.
 */
public enum Technique {
    /** Pareto 80/20 บน Score = ความถี่ × น้ำหนัก */
    PARETO,
    /** Chi-square goodness-of-fit (H0: การกระจายสม่ำเสมอ) บนความถี่ */
    HYPOTHESIS
}
