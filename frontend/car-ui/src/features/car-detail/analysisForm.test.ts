import { describe, expect, it } from 'vitest';
import { EMPTY_ANALYSIS_FORM, fromAnalysisData, parseNumbers, toAnalysisData } from './analysisForm';

describe('analysisForm', () => {
  it('แยกตัวเลขที่คั่นด้วยจุลภาค/ช่องว่าง/ขึ้นบรรทัด', () => {
    // Step 1: รูปแบบผสม
    expect(parseNumbers('1, 2 3\n4.5')).toEqual([1, 2, 3, 4.5]);
    expect(parseNumbers('')).toEqual([]);
  });

  it('แปลงข้อความ FMEA เป็นรายการ และแปลงกลับได้เหมือนเดิม', () => {
    // Step 1: ข้อความสองบรรทัด
    const form = { ...EMPTY_ANALYSIS_FORM, lines: 'ไม่ได้ review | defect หลุด | ไม่มี checklist | 8 | 4 | 3 | กระทบลูกค้า | เกิดบ่อย | ตรวจยาก\n\nmode2 | e | c | 2 | 2 | 2' };
    const data = toAnalysisData('FMEA', form, []);
    expect(data.type).toBe('FMEA');
    if (data.type !== 'FMEA') return;
    expect(data.items).toHaveLength(2);
    expect(data.items[0]).toMatchObject({ failureMode: 'ไม่ได้ review', severity: 8, occurrence: 4, detection: 3, detectionRationale: 'ตรวจยาก' });
    expect(data.items[1]?.severityRationale).toBe('');
    // Step 2: แปลงกลับ
    expect(toAnalysisData('FMEA', fromAnalysisData(data), [])).toEqual(data);
  });

  it('Fishbone แยกหมวดและสาเหตุ, สถิติแบบพรรณนาไม่ส่งชุดที่สอง', () => {
    // Step 1: Fishbone
    const fb = toAnalysisData('FISHBONE', { ...EMPTY_ANALYSIS_FORM, problem: 'p', lines: 'Method: ไม่มี checklist; ไม่มี gate\nMan:' }, []);
    expect(fb).toEqual({ type: 'FISHBONE', problem: 'p', categories: [{ name: 'Method', causes: ['ไม่มี checklist', 'ไม่มี gate'] }, { name: 'Man', causes: [] }] });
    // Step 2: สถิติ
    const st = toAnalysisData('STATISTICS', { ...EMPTY_ANALYSIS_FORM, statKind: 'DESCRIPTIVE', before: '1 2 3', after: '9 9' }, []);
    expect(st.type === 'STATISTICS' && st.after).toEqual([]);
  });

  it('Pareto ใช้ปัญหาที่เสนอของรอบ', () => {
    // Step 1: candidates
    const data = toAnalysisData('PARETO', EMPTY_ANALYSIS_FORM, [
      { id: 'c1', no: 1, category: 'A', description: null, frequency: 54, weight: 1, source: null },
    ]);
    expect(data).toEqual({ type: 'PARETO', items: [{ id: 'c1', no: 1, category: 'A', frequency: 54, weight: 1 }] });
  });
});
