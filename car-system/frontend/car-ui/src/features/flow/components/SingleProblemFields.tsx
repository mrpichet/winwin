import { FormField } from '../../../components/FormField';
import type { Step1Metadata } from '../step1Metadata';

export interface SingleProblemFieldsProps {
  meta: Step1Metadata;
  onChange: (patch: Partial<Step1Metadata>) => void;
}

/**
 * ฟอร์มกรอกรายละเอียดปัญหาเดี่ยว (Single Problem) ใน Step 1 สำหรับ Project CAR.
 */
export function SingleProblemFields({ meta, onChange }: SingleProblemFieldsProps) {
  return (
    <fieldset className="card stack single-problem-box" data-testid="single-problem-section">
      <legend>รายละเอียดปัญหาเดี่ยว (Single Problem)</legend>
      <p className="hint">
        โหมด Single Problem ทราบปัญหาเป้าหมายแล้ว — หลังบันทึก ระบบจะพาไปยังหน้า <strong>วิเคราะห์สาเหตุราก</strong> เพื่อเลือกเครื่องมือ (Fishbone / 5 Whys / FMEA) ทันทีโดยข้ามขั้นคัดเลือกปัญหา
      </p>
      <div className="form-grid">
        <FormField label="ชื่อปัญหา (Problem Statement)">
          <input
            type="text"
            data-testid="single-problem-name"
            placeholder="เว้นว่างเพื่อใช้ชื่อเดียวกับชื่อ CAR"
            value={meta.singleProblemName ?? ''}
            maxLength={200}
            onChange={(e) => {
              onChange({ singleProblemName: e.target.value });
            }}
          />
        </FormField>
        <FormField label="หมวดหมู่ปัญหา (Category)">
          <input
            type="text"
            data-testid="single-problem-category"
            placeholder="เช่น Requirement, Testing, Deployment"
            value={meta.singleProblemCategory ?? ''}
            maxLength={200}
            onChange={(e) => {
              onChange({ singleProblemCategory: e.target.value });
            }}
          />
        </FormField>
        <FormField label="ความถี่ / ค่าตั้งต้น (Baseline)">
          <input
            type="number"
            min={1}
            max={1000000}
            step={1}
            data-testid="single-problem-frequency"
            value={meta.singleProblemFrequency ?? '1'}
            onChange={(e) => {
              onChange({ singleProblemFrequency: e.target.value });
            }}
          />
        </FormField>
      </div>
      <FormField label="รายละเอียดปัญหา (ไม่บังคับ)">
        <textarea
          rows={2}
          data-testid="single-problem-description"
          placeholder="อธิบายบริบทหรือผลกระทบของปัญหาเบื้องต้น"
          value={meta.singleProblemDescription ?? ''}
          maxLength={2000}
          onChange={(e) => {
            onChange({ singleProblemDescription: e.target.value });
          }}
        />
      </FormField>
    </fieldset>
  );
}
