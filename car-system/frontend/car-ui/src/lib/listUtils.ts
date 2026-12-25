/**
 * ย้ายสมาชิกใน array จากตำแหน่ง fromIndex ไปยัง toIndex โดยไม่แก้ไข array ต้นฉบับ.
 * หากตำแหน่งไม่ถูกต้องหรือเท่ากัน จะคืนค่าสำเนาเดิม.
 */
export function reorderList<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}
