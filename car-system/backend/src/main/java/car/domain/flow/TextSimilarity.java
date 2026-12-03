package car.domain.flow;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * ความคล้ายของข้อความด้วย Jaccard ของ character bigram — ใช้ได้กับภาษาไทยซึ่งไม่มีการเว้นวรรคระหว่างคำ.
 */
public final class TextSimilarity {

    private TextSimilarity() {
    }

    /**
     * ทำข้อความให้อยู่ในรูปเปรียบเทียบได้: ตัวพิมพ์เล็ก ตัดช่องว่าง/เครื่องหมาย.
     *
     * @param s ข้อความ
     * @return ข้อความที่ normalize แล้ว ("" ถ้า null)
     */
    public static String normalize(String s) {
        // Step 1: ตัวพิมพ์เล็ก แล้วเก็บเฉพาะตัวอักษร/ตัวเลข (รวมอักษรไทยและสระ/วรรณยุกต์)
        if (s == null) {
            return "";
        }
        StringBuilder b = new StringBuilder();
        s.toLowerCase(Locale.ROOT).codePoints()
                .filter(cp -> Character.isLetterOrDigit(cp) || Character.getType(cp) == Character.NON_SPACING_MARK)
                .forEach(b::appendCodePoint);
        return b.toString();
    }

    /**
     * Jaccard similarity ของ bigram.
     *
     * @param a ข้อความที่หนึ่ง
     * @param b ข้อความที่สอง
     * @return 0–1 (1 = เหมือนกัน)
     */
    public static double similarity(String a, String b) {
        // Step 1: normalize แล้วเทียบกรณีพิเศษ
        String x = normalize(a);
        String y = normalize(b);
        if (x.isEmpty() || y.isEmpty()) {
            return 0;
        }
        if (x.equals(y)) {
            return 1;
        }
        // Step 2: |A ∩ B| / |A ∪ B|
        Set<String> ba = bigrams(x);
        Set<String> bb = bigrams(y);
        Set<String> inter = new HashSet<>(ba);
        inter.retainAll(bb);
        Set<String> union = new HashSet<>(ba);
        union.addAll(bb);
        return union.isEmpty() ? 0 : (double) inter.size() / union.size();
    }

    private static Set<String> bigrams(String s) {
        Set<String> out = new HashSet<>();
        if (s.length() == 1) {
            out.add(s);
        }
        for (int i = 0; i + 2 <= s.length(); i++) {
            out.add(s.substring(i, i + 2));
        }
        return out;
    }
}
