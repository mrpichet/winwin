package car.domain.flow.rootcause;

import java.util.Objects;

/**
 * แถว FMEA: RPN = Severity × Occurrence × Detection (แต่ละค่า 1–10).
 *
 * @param id          รหัส
 * @param failureMode รูปแบบความล้มเหลว
 * @param effect      ผลกระทบ
 * @param cause       สาเหตุ
 * @param severity    S (1–10)
 * @param occurrence  O (1–10)
 * @param detection   D (1–10)
 * @param source      ที่มา
 */
public record FmeaItem(String id, String failureMode, String effect, String cause, int severity, int occurrence,
                       int detection, ItemSource source) implements RootCauseItem {

    /**
     * Risk Priority Number.
     *
     * @return S × O × D
     */
    public int rpn() {
        return severity * occurrence * detection;
    }

    @Override
    public String text() {
        return cause;
    }

    @Override
    public FmeaItem withSource(ItemSource s) {
        return new FmeaItem(id, failureMode, effect, cause, severity, occurrence, detection, s);
    }

    @Override
    public boolean sameContent(RootCauseItem other) {
        return other instanceof FmeaItem f && Objects.equals(f.failureMode, failureMode) && Objects.equals(f.effect, effect)
                && Objects.equals(f.cause, cause) && f.severity == severity && f.occurrence == occurrence
                && f.detection == detection;
    }
}
