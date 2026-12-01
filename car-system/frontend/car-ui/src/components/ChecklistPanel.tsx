/** รายการในเช็กลิสต์. */
export interface ChecklistItem {
  id: string;
  label: string;
  ok: boolean;
  detail?: string | undefined;
}

/**
 * แผงเช็กลิสต์เงื่อนไข (เช่น เงื่อนไขก่อนเปลี่ยนสถานะ) — ข้อมูลมาจาก blockers ของ backend.
 * @param props หัวข้อ รายการ และคำเตือน
 * @returns JSX
 */
export function ChecklistPanel({
  title,
  items,
  warnings = [],
  emptyText = 'ไม่มีเงื่อนไขที่ต้องตรวจ',
}: {
  title: string;
  items: ChecklistItem[];
  warnings?: string[];
  emptyText?: string;
}) {
  // Step 1: นับรายการที่ผ่าน
  const passed = items.filter((i) => i.ok).length;
  // Step 2: render
  return (
    <section className="checklist" aria-label={title}>
      <h3 className="checklist-title">
        {title}
        {items.length > 0 && (
          <span className="checklist-count">
            ({passed}/{items.length} ผ่าน)
          </span>
        )}
      </h3>
      {items.length === 0 ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <ul>
          {items.map((i) => (
            <li key={i.id} className={i.ok ? 'check-ok' : 'check-fail'}>
              <span aria-hidden="true">{i.ok ? '✔' : '✖'}</span>
              <span className="visually-hidden">{i.ok ? 'ผ่าน: ' : 'ยังไม่ผ่าน: '}</span>
              <span>{i.label}</span>
              {i.detail && <span className="check-detail"> — {i.detail}</span>}
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="check-warnings" aria-label="คำเตือน">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
