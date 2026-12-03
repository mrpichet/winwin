package car.domain.flow;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * เสนอการจัดกลุ่มปัญหาที่คล้ายกัน (ขั้นที่ 3) — ผู้ใช้ยืนยันหรือแก้ไขได้เสมอ.
 *
 * <p>อัลกอริทึม (deterministic):</p>
 * <ol>
 *   <li>รวมปัญหาที่หมวดเหมือนกันหรือคล้ายกันมาก (bigram ≥ {@value #CATEGORY_THRESHOLD}) เป็นกลุ่มเดียว</li>
 *   <li>ปัญหาที่ไม่มีหมวด: ผูกกับกลุ่มที่ชื่อ/รายละเอียดคล้ายที่สุด ถ้าคล้าย ≥ {@value #TEXT_THRESHOLD}</li>
 *   <li>ที่เหลือจับกลุ่มกันเองแบบ single-linkage ด้วยเกณฑ์เดียวกัน</li>
 *   <li>ชื่อกลุ่ม = หมวดที่พบบ่อยที่สุดในกลุ่ม (หรือชื่อปัญหาแรกถ้าไม่มีหมวด)</li>
 * </ol>
 */
public final class ProblemGrouper {

    /** เกณฑ์ความคล้ายของชื่อหมวดที่ถือว่าเป็นหมวดเดียวกัน */
    public static final double CATEGORY_THRESHOLD = 0.5;
    /** เกณฑ์ความคล้ายของข้อความปัญหา */
    public static final double TEXT_THRESHOLD = 0.3;

    private ProblemGrouper() {
    }

    /**
     * เสนอกลุ่ม.
     *
     * @param problems ปัญหาทั้งหมดในตาราง
     * @param idPrefix คำนำหน้ารหัสกลุ่ม (เช่น "g")
     * @return กลุ่มที่เสนอ (origin = SYSTEM) เรียงตามความถี่รวมมาก→น้อย
     */
    public static List<ProblemGroup> suggest(List<FlowProblem> problems, String idPrefix) {
        // Step 1: กลุ่มตามหมวด (รวมหมวดที่ชื่อคล้ายกันมาก)
        List<List<FlowProblem>> clusters = new ArrayList<>();
        List<String> clusterKeys = new ArrayList<>();
        List<FlowProblem> uncategorized = new ArrayList<>();
        for (FlowProblem p : problems) {
            if (TextSimilarity.normalize(p.category()).isEmpty()) {
                uncategorized.add(p);
                continue;
            }
            int best = bestIndex(clusterKeys, p.category(), CATEGORY_THRESHOLD);
            if (best < 0) {
                clusters.add(new ArrayList<>(List.of(p)));
                clusterKeys.add(p.category());
            } else {
                clusters.get(best).add(p);
            }
        }
        // Step 2: ปัญหาไม่มีหมวด → กลุ่มที่ข้อความคล้ายที่สุด หรือจับกลุ่มกันเอง
        for (FlowProblem p : uncategorized) {
            int best = -1;
            double bestSim = TEXT_THRESHOLD;
            for (int i = 0; i < clusters.size(); i++) {
                for (FlowProblem q : clusters.get(i)) {
                    double sim = Math.max(TextSimilarity.similarity(text(p), text(q)),
                            TextSimilarity.similarity(text(p), clusterKeys.get(i)));
                    if (sim >= bestSim) {
                        bestSim = sim;
                        best = i;
                    }
                }
            }
            if (best < 0) {
                clusters.add(new ArrayList<>(List.of(p)));
                clusterKeys.add("");
            } else {
                clusters.get(best).add(p);
            }
        }
        // Step 3: สร้างกลุ่มพร้อมชื่อ แล้วเรียงตามความถี่รวม
        List<ProblemGroup> out = new ArrayList<>();
        clusters.sort(Comparator.comparingInt((List<FlowProblem> c) -> c.stream().mapToInt(FlowProblem::frequency).sum())
                .reversed());
        int n = 1;
        for (List<FlowProblem> c : clusters) {
            out.add(new ProblemGroup(idPrefix + "-" + n++, nameOf(c), c.stream().map(FlowProblem::id).toList(),
                    GroupOrigin.SYSTEM));
        }
        return out;
    }

    private static int bestIndex(List<String> keys, String value, double threshold) {
        int best = -1;
        double bestSim = threshold;
        for (int i = 0; i < keys.size(); i++) {
            double sim = TextSimilarity.similarity(keys.get(i), value);
            if (sim >= bestSim) {
                bestSim = sim;
                best = i;
            }
        }
        return best;
    }

    private static String text(FlowProblem p) {
        return (p.name() == null ? "" : p.name()) + " " + (p.description() == null ? "" : p.description());
    }

    private static String nameOf(List<FlowProblem> cluster) {
        // Step 1: หมวดที่พบบ่อยที่สุด (เสมอกันเลือกตามลำดับที่พบ)
        Map<String, Long> counts = cluster.stream().map(FlowProblem::category)
                .filter(c -> c != null && !c.isBlank()).map(String::trim)
                .collect(Collectors.groupingBy(Function.identity(), LinkedHashMap::new, Collectors.counting()));
        return counts.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey)
                .orElse(cluster.getFirst().name());
    }
}
