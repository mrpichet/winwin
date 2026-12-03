package car.domain.flow.rootcause;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * ตัวสร้างสาเหตุแบบใช้กฎ (ค่าเริ่มต้น, Java ล้วน, ไม่ส่งข้อมูลออกนอกระบบ).
 *
 * <ol>
 *   <li>ใช้หมวดและรายละเอียดของปัญหาหาคำสำคัญ (requirement, test, deploy, ...) เพื่อเลือกสาเหตุที่เกี่ยวข้อง</li>
 *   <li>นำสาเหตุที่เคยยืนยันใน CAR ก่อนหน้าหมวดเดียวกันมาใช้ก่อน (เรียงตามจำนวนครั้ง)</li>
 *   <li>เติมด้วยแม่แบบ: Fishbone 6M, ห่วงโซ่ 5 Whys, FMEA (S/O/D → RPN)</li>
 * </ol>
 */
public class RuleBasedRootCauseGenerator implements RootCauseGenerator {

    /** จำนวนสาเหตุในอดีตสูงสุดที่นำมาใช้ */
    public static final int MAX_PAST = 3;

    /** คำสำคัญ → สาเหตุเฉพาะเรื่องตามกิ่ง 6M */
    private static final Map<String, Map<FishboneCategory, String>> TOPICS = new LinkedHashMap<>();

    static {
        TOPICS.put("requirement|ข้อกำหนด|ความต้องการ|scope|ขอบเขต", Map.of(
                FishboneCategory.MAN, "ผู้เกี่ยวข้องฝั่งลูกค้าไม่ได้ร่วมทบทวนความต้องการ",
                FishboneCategory.METHOD, "ไม่มีขั้นตอนยืนยันและ sign-off ความต้องการก่อนพัฒนา",
                FishboneCategory.MATERIAL, "เอกสารความต้องการไม่ครบหรือไม่มีเกณฑ์การยอมรับ",
                FishboneCategory.MEASUREMENT, "ไม่ได้ติดตามจำนวนการเปลี่ยนแปลงความต้องการ"));
        TOPICS.put("test|ทดสอบ|defect|bug|ข้อบกพร่อง|uat|หลุด", Map.of(
                FishboneCategory.METHOD, "กรณีทดสอบไม่ครอบคลุมเส้นทางผิดปกติและกรณีขอบ",
                FishboneCategory.MACHINE, "ไม่มีการทดสอบอัตโนมัติใน pipeline",
                FishboneCategory.MEASUREMENT, "ไม่ได้วัด test coverage หรือ defect escape rate",
                FishboneCategory.MAN, "ทีมไม่ได้ทำ peer review โค้ดก่อนส่งทดสอบ"));
        TOPICS.put("deploy|release|ติดตั้ง|ปล่อย|environment|สภาพแวดล้อม|server", Map.of(
                FishboneCategory.MACHINE, "สภาพแวดล้อมทดสอบกับ production ตั้งค่าไม่ตรงกัน",
                FishboneCategory.METHOD, "ขั้นตอน deploy ทำด้วยมือและไม่มี checklist",
                FishboneCategory.ENVIRONMENT, "ช่วงเวลาที่อนุมัติให้ deploy สั้นและมีงานซ้อนกัน"));
        TOPICS.put("schedule|กำหนดการ|ล่าช้า|delay|ประมาณการ|estimate", Map.of(
                FishboneCategory.METHOD, "การประมาณการไม่ได้ใช้ข้อมูลจริงจากโครงการก่อนหน้า",
                FishboneCategory.MAN, "ทรัพยากรบุคคลถูกแบ่งไปหลายโครงการพร้อมกัน",
                FishboneCategory.MEASUREMENT, "ไม่ได้ติดตามความคืบหน้าเทียบแผนเป็นรายสัปดาห์"));
    }

    /** สาเหตุทั่วไปเมื่อไม่พบคำสำคัญ */
    private static final Map<FishboneCategory, String> GENERIC = Map.of(
            FishboneCategory.MAN, "ทักษะหรือความเข้าใจของผู้ปฏิบัติงานไม่เพียงพอ",
            FishboneCategory.MACHINE, "เครื่องมือหรือระบบที่ใช้ไม่รองรับงานอย่างเหมาะสม",
            FishboneCategory.METHOD, "กระบวนการทำงานไม่ชัดเจนหรือไม่ได้ปฏิบัติตาม",
            FishboneCategory.MATERIAL, "ข้อมูลนำเข้าไม่ครบถ้วนหรือไม่ถูกต้อง",
            FishboneCategory.MEASUREMENT, "ไม่มีตัวชี้วัดที่ตรวจพบปัญหาได้เร็ว",
            FishboneCategory.ENVIRONMENT, "แรงกดดันด้านเวลาและการสื่อสารระหว่างทีม");

    @Override
    public ItemSource source() {
        return ItemSource.SYSTEM_RULE;
    }

    @Override
    public RootCauseAnalysis generate(RootCauseRequest request) {
        // Step 1: เตรียมสาเหตุตามหัวข้อ + สาเหตุในอดีต
        Map<FishboneCategory, String> topical = topicalCauses(request);
        List<PastCause> past = request.pastCauses().stream().limit(MAX_PAST).toList();
        String problem = request.category() == null || request.category().isBlank() ? "ปัญหานี้" : request.category().trim();
        // Step 2: สร้างตามวิธี
        RootCauseAnalysis out = switch (request.method()) {
            case FISHBONE -> fishbone(topical, past);
            case FIVE_WHYS -> fiveWhys(problem, topical, past);
            case FMEA -> fmea(problem, topical, past);
        };
        // Step 3: ผลต้องผ่าน schema เดียวกับข้อมูลผู้ใช้
        if (!RootCauseSchema.validate(out).isEmpty()) {
            throw new RootCauseGenerationException("ผลของระบบกฎไม่ผ่าน schema", null);
        }
        return out;
    }

    private Map<FishboneCategory, String> topicalCauses(RootCauseRequest request) {
        // Step 1: รวมข้อความทั้งหมดเป็นตัวพิมพ์เล็กแล้วหาคำสำคัญ
        String haystack = (request.category() + " " + String.join(" ", request.descriptions())).toLowerCase(Locale.ROOT);
        Map<FishboneCategory, String> out = new LinkedHashMap<>(GENERIC);
        for (Map.Entry<String, Map<FishboneCategory, String>> topic : TOPICS.entrySet()) {
            for (String kw : topic.getKey().split("\\|")) {
                if (haystack.contains(kw)) {
                    out.putAll(topic.getValue());
                    break;
                }
            }
        }
        return out;
    }

    private FishboneAnalysis fishbone(Map<FishboneCategory, String> topical, List<PastCause> past) {
        List<FishboneItem> items = new ArrayList<>();
        int n = 1;
        // Step 1: สาเหตุในอดีตไว้กิ่ง Method (ปรับกิ่งได้ภายหลัง)
        for (PastCause p : past) {
            items.add(new FishboneItem("rc-" + n++, FishboneCategory.METHOD,
                    p.text() + " (เคยยืนยันแล้ว " + p.count() + " ครั้ง)", ItemSource.SYSTEM_RULE));
        }
        // Step 2: กิ่งละ 1 สาเหตุจากหัวข้อ/แม่แบบ
        for (FishboneCategory c : FishboneCategory.values()) {
            items.add(new FishboneItem("rc-" + n++, c, topical.get(c), ItemSource.SYSTEM_RULE));
        }
        return new FishboneAnalysis(items);
    }

    private FiveWhysAnalysis fiveWhys(String problem, Map<FishboneCategory, String> topical, List<PastCause> past) {
        // Step 1: ห่วงโซ่จากอาการ → กระบวนการ → การควบคุม → การวัด → ระบบบริหาร
        String deepest = past.isEmpty() ? "องค์กรยังไม่มีมาตรฐานและการทบทวนกระบวนการนี้อย่างสม่ำเสมอ" : past.getFirst().text();
        List<String> answers = List.of(
                topical.get(FishboneCategory.METHOD),
                topical.get(FishboneCategory.MATERIAL),
                topical.get(FishboneCategory.MEASUREMENT),
                topical.get(FishboneCategory.MAN),
                deepest);
        List<WhyItem> items = new ArrayList<>();
        String previous = problem;
        for (int i = 0; i < answers.size(); i++) {
            items.add(new WhyItem("rc-" + (i + 1), i + 1, "ทำไม " + previous + "?", answers.get(i), ItemSource.SYSTEM_RULE));
            previous = answers.get(i);
        }
        return new FiveWhysAnalysis(items);
    }

    private FmeaAnalysis fmea(String problem, Map<FishboneCategory, String> topical, List<PastCause> past) {
        List<FmeaItem> items = new ArrayList<>();
        int n = 1;
        // Step 1: สาเหตุในอดีตมีโอกาสเกิดสูง (O = 7)
        for (PastCause p : past) {
            items.add(new FmeaItem("rc-" + n++, problem, "งานต้องแก้ไขซ้ำและส่งมอบล่าช้า", p.text(), 7, 7, 5,
                    ItemSource.SYSTEM_RULE));
        }
        // Step 2: แม่แบบจากกิ่ง Method / Measurement / Man (ค่าเริ่มต้นกลาง ๆ ให้ผู้ใช้ปรับ)
        items.add(new FmeaItem("rc-" + n++, problem, "ลูกค้าได้รับผลงานที่ไม่ตรงความต้องการ",
                topical.get(FishboneCategory.METHOD), 7, 5, 5, ItemSource.SYSTEM_RULE));
        items.add(new FmeaItem("rc-" + n++, problem, "ตรวจพบปัญหาช้าและต้นทุนแก้ไขสูง",
                topical.get(FishboneCategory.MEASUREMENT), 6, 5, 7, ItemSource.SYSTEM_RULE));
        items.add(new FmeaItem("rc-" + n, problem, "คุณภาพงานไม่สม่ำเสมอ",
                topical.get(FishboneCategory.MAN), 5, 4, 5, ItemSource.SYSTEM_RULE));
        return new FmeaAnalysis(items);
    }
}
