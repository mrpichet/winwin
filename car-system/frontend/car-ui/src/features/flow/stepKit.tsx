import { useState, type ReactNode } from 'react';
import { request } from '../../api/client';
import { ApiError, errorMessage } from '../../api/errors';
import type { FlowDetail } from '../../api/flowTypes';
import type { Project } from '../../api/types';
import { useToast } from '../../app/toast';
import { hasErrors, type FieldErrors } from './flowValidation';

/** props ที่ทุกขั้นได้รับ. */
export interface StepProps {
  flow: FlowDetail;
  /** เรียกเมื่อบันทึกสำเร็จ; next = ไปขั้นถัดไป */
  onSaved: (flow: FlowDetail, next: boolean) => void;
  /** เรียกเมื่อ Auto-Save สำเร็จ (อัปเดต state โดยไม่ remount หน้าและไม่ขึ้น toast) */
  onAutoSaved?: (flow: FlowDetail) => void;
  /** ไปขั้นถัดไปโดยไม่บันทึก (ใช้เมื่อข้อมูลไม่เปลี่ยน) */
  onNext: () => void;
  /** ย้อนกลับ */
  onBack: () => void;
}

/**
 * โหลดรายชื่อโครงการที่เปิดใช้.
 * @param signal สัญญาณยกเลิก
 * @returns รายชื่อโครงการ
 */
export function listProjects(signal?: AbortSignal): Promise<Project[]> {
  // Step 1: GET /projects
  return request<Project[]>('/projects', signal ? { signal } : {});
}

/**
 * hook สำหรับบันทึกขั้น: ตรวจฝั่ง UI ก่อน, ส่งคำขอ, แปลง 400 เป็นข้อผิดพลาดรายช่อง และแสดง toast เมื่อผิดพลาดอื่น.
 * @returns สถานะและฟังก์ชัน run
 */
export function useStepSave() {
  // Step 1: state
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  /**
   * ตรวจแล้วบันทึก.
   * @param check ข้อผิดพลาดจากการตรวจฝั่ง UI
   * @param action คำขอไป backend
   * @returns ผลลัพธ์ หรือ null ถ้าไม่ผ่าน/ผิดพลาด
   */
  const run = async <T,>(check: FieldErrors, action: () => Promise<T>): Promise<T | null> => {
    // Step 2: ไม่ผ่านการตรวจ → แสดงข้อผิดพลาด ไม่ส่งคำขอ
    setErrors(check);
    if (hasErrors(check)) {
      toast.show('ข้อมูลยังไม่ครบหรือไม่ถูกต้อง กรุณาแก้ไขตามข้อความสีแดง', 'error');
      return null;
    }
    // Step 3: ส่งคำขอ
    setBusy(true);
    try {
      return await action();
    } catch (e) {
      // Step 4: 400 → ข้อผิดพลาดรายช่อง; อื่น ๆ → toast
      if (e instanceof ApiError && e.fieldErrors.length > 0) {
        const next: FieldErrors = {};
        for (const f of e.fieldErrors) next[f.field] ??= f.message;
        setErrors(next);
        toast.show(e.fieldErrors.map((f) => f.message).slice(0, 3).join(' / '), 'error');
        return null;
      }
      toast.show(errorMessage(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, errors, setErrors, run };
}

/**
 * สรุปข้อผิดพลาดของขั้น (role=alert) — แสดงเฉพาะข้อผิดพลาดระดับขั้นที่ไม่ผูกกับช่องใดช่องหนึ่ง หรือทั้งหมดเมื่อ all=true.
 * @param props ข้อผิดพลาดและ key ที่แสดง
 * @returns JSX หรือ null
 */
export function StepErrors({ errors, keys }: { errors: FieldErrors; keys?: string[] }) {
  // Step 1: เลือกข้อความที่จะแสดง
  const items = Object.entries(errors).filter(([k]) => !keys || keys.includes(k));
  if (items.length === 0) return null;
  // Step 2: render
  return (
    <div className="banner banner-danger" role="alert" data-testid="step-errors">
      <ul className="inline-list">
        {items.map(([k, m]) => (
          <li key={k}>{m}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * แถบปุ่มท้ายขั้น: ย้อนกลับ / ปุ่มหลัก.
 * @param props ปุ่มและสถานะ
 * @returns JSX
 */
export function StepNav({
  step,
  busy,
  canEdit,
  onBack,
  primaryLabel = 'ขั้นตอนต่อไป',
  onPrimary,
  extra,
}: {
  step: number;
  busy: boolean;
  canEdit: boolean;
  onBack?: () => void;
  primaryLabel?: string;
  onPrimary?: () => void;
  extra?: ReactNode;
}) {
  // Step 1: render
  return (
    <div className="flow-nav">
      <div className="button-row">
        {step > 1 && onBack && (
          <button type="button" className="btn" onClick={onBack} data-testid="step-back">
            ย้อนกลับ
          </button>
        )}
      </div>
      <div className="button-row">
        {extra}
        {onPrimary && (
          <button
            type="button"
            className="btn btn-primary"
            data-testid="step-next"
            disabled={busy || !canEdit}
            aria-busy={busy || undefined}
            onClick={onPrimary}
          >
            {busy ? 'กำลังบันทึก…' : primaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * แปลงข้อความเป็นตัวเลข (ว่าง → NaN เพื่อให้การตรวจจับได้).
 * @param v ข้อความ
 * @returns ตัวเลข
 */
export function toNumber(v: string): number {
  // Step 1: ว่างไม่ใช่ 0
  return v.trim() === '' ? Number.NaN : Number(v);
}

/**
 * สร้างรหัสใหม่ที่ไม่ซ้ำกับรหัสที่มีอยู่.
 * @param prefix คำนำหน้า
 * @param existing รหัสที่มีอยู่
 * @returns รหัสใหม่
 */
export function nextId(prefix: string, existing: readonly string[]): string {
  // Step 1: เพิ่มเลขจนไม่ซ้ำ
  let n = existing.length + 1;
  while (existing.includes(`${prefix}${String(n)}`)) n++;
  return `${prefix}${String(n)}`;
}
