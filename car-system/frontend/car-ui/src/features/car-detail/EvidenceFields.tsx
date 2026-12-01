import type { EvidenceInput } from '../../api/types';
import { FormField } from '../../components/FormField';

/**
 * ช่องกรอกหลักฐาน (ชื่อ + ลิงก์ http/https + คำอธิบาย).
 * @param props ค่าปัจจุบันและ callback
 * @returns JSX
 */
export function EvidenceFields({
  value,
  onChange,
  methods,
}: {
  value: EvidenceInput;
  onChange: (v: EvidenceInput) => void;
  methods?: { id: string; name: string }[];
}) {
  // Step 1: render ช่องกรอก
  return (
    <>
      <FormField label="ชื่อหลักฐาน" required>
        <input value={value.title} maxLength={200} onChange={(e) => { onChange({ ...value, title: e.target.value }); }} />
      </FormField>
      <FormField label="ลิงก์ (http/https)" hint="เช่น ลิงก์รายงานหรือไฟล์ในระบบเอกสารขององค์กร">
        <input type="url" value={value.url} maxLength={2048} placeholder="https://" onChange={(e) => { onChange({ ...value, url: e.target.value }); }} />
      </FormField>
      <FormField label="คำอธิบาย">
        <textarea rows={2} value={value.description ?? ''} onChange={(e) => { onChange({ ...value, description: e.target.value }); }} />
      </FormField>
      {methods && (
        <FormField label="เป็นผลของวิธีวิเคราะห์">
          <select value={value.methodId ?? ''} onChange={(e) => { onChange({ ...value, methodId: e.target.value || null }); }}>
            <option value="">— ไม่ระบุ —</option>
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </FormField>
      )}
    </>
  );
}

/** ค่าว่างของหลักฐาน. */
export const EMPTY_EVIDENCE: EvidenceInput = { title: '', url: '', description: '', methodId: null };
