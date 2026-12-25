import { describe, expect, it } from 'vitest';
import type { FlowProblem, ProblemGroup, ScopeInput } from '../../api/flowTypes';
import {
  validateActions,
  validateCauses,
  validateEffectiveness,
  validateGroups,
  validateProblems,
  validateRootCause,
  validateScope,
  validateSelection,
  validateWeights,
} from './flowValidation';

const SCOPE: ScopeInput = { title: 'CAR', level: 'PROJECT', mode: 'PROJECTS', projectCodes: ['PRJ-A'], from: null, to: null, technique: 'PARETO' };

/**
 * สร้างปัญหาสำหรับทดสอบ.
 * @param id รหัส
 * @param patch ค่าที่ต่าง
 * @returns ปัญหา
 */
function problem(id: string, patch: Partial<FlowProblem> = {}): FlowProblem {
  // Step 1: ค่าเริ่มต้นที่ถูกต้อง
  return { id, name: `ปัญหา ${id}`, category: 'Testing', projectCode: 'PRJ-A', description: null, frequency: 2, weight: 3, ...patch };
}

describe('validateScope (ขั้นที่ 1)', () => {
  it('Project CAR ต้องมี 1 โครงการพอดี', () => {
    expect(validateScope(SCOPE)).toEqual({});
    expect(validateScope({ ...SCOPE, projectCodes: [] }).projectCodes).toContain('1 โครงการพอดี');
    expect(validateScope({ ...SCOPE, projectCodes: ['A', 'B'] }).projectCodes).toBeDefined();
    expect(validateScope({ ...SCOPE, title: ' ' }).title).toBe('กรุณากรอกชื่อ CAR');
  });

  it('Organization CAR: ≥ 2 โครงการ หรือช่วงวันที่ที่ถูกต้อง (ไม่เกิน 3 ปี)', () => {
    const org: ScopeInput = { ...SCOPE, level: 'ORGANIZATION' };
    expect(validateScope(org).projectCodes).toContain('อย่างน้อย 2');
    expect(validateScope({ ...org, projectCodes: ['A', 'B'] })).toEqual({});
    const range: ScopeInput = { ...org, mode: 'DATE_RANGE', projectCodes: [] };
    expect(validateScope(range).from).toBeDefined();
    expect(validateScope({ ...range, from: '2026-05-01', to: '2026-04-01' }).to).toContain('ไม่ก่อนวันเริ่ม');
    expect(validateScope({ ...range, from: '2020-01-01', to: '2026-01-01' }).to).toContain('3 ปี');
    expect(validateScope({ ...range, from: '2026-01-01', to: '2026-03-31' })).toEqual({});
  });

  it('รองรับ FMEA อัตโนมัติ (ไม่บังคับเลือกเทคนิคเสริม) และต้องเลือก Process เมื่อตรวจ Step 0', () => {
    expect(validateScope(SCOPE, [], 'WIP-SE').techniques).toContain('อย่างน้อย 1 เทคนิค');
    expect(validateScope(SCOPE, ['FMEA'], 'WIP-SE')).toEqual({});
    expect(validateScope(SCOPE, ['FMEA', 'PICK_CHART', 'PARETO'], null).process).toContain('Process');
    expect(validateScope(SCOPE, ['FMEA', 'PICK_CHART', 'PARETO'], 'WIP-PM')).toEqual({});
  });
});

describe('validateProblems (ขั้นที่ 2)', () => {
  it('ตรวจช่องบังคับ รหัสซ้ำ โครงการนอกขอบเขต น้ำหนัก และความถี่รวม', () => {
    expect(validateProblems([problem('P1')], ['PRJ-A'])).toEqual({});
    const e = validateProblems(
      [problem('P1', { category: '' }), problem('P1'), problem('P3', { projectCode: 'PRJ-X' }), problem('P4', { weight: 11 })],
      ['PRJ-A'],
    );
    expect(e['problems[0].category']).toBeUndefined();
    expect(e['problems[1].id']).toContain('ซ้ำ');
    expect(e['problems[2].projectCode']).toContain('นอกขอบเขต');
    expect(e['problems[3].weight']).toContain('1–10');
    expect(validateProblems([problem('P1', { frequency: 0 })], null).problems).toContain('มากกว่า 0');
    expect(validateProblems([], null).problems).toContain('อย่างน้อย 1');
  });

  it('uses Weight as part of the duplicate key and compares equivalent decimal text equally', () => {
    const first = problem('P1', { name: 'Same problem', weight: '2' });
    const differentWeight = problem('P2', { name: 'Same problem', weight: '2.5' });
    const identical = problem('P3', { name: 'Same problem', weight: '2.000' });

    expect(validateProblems([first, differentWeight], ['PRJ-A'])).toEqual({});
    expect(validateProblems([first, identical], ['PRJ-A'])['problems[1].name']).toContain('ข้อมูลซ้ำ');
  });
});

describe('validateGroups (ขั้นที่ 3)', () => {
  it('ทุกปัญหาต้องอยู่ในกลุ่มเดียว ชื่อไม่ว่างไม่ซ้ำ และกลุ่มไม่ว่าง', () => {
    const ps = [problem('P1'), problem('P2'), problem('P3')];
    const ok: ProblemGroup[] = [
      { id: 'g1', name: 'A', problemIds: ['P1', 'P2'], origin: 'SYSTEM' },
      { id: 'g2', name: 'B', problemIds: ['P3'], origin: 'USER' },
    ];
    expect(validateGroups(ok, ps)).toEqual({});
    // อนุญาตให้มีปัญหาที่ยังไม่ได้จัดกลุ่มเหลืออยู่ได้
    expect(validateGroups([ok[0] as ProblemGroup], ps)).toEqual({});
    const dup = validateGroups([...ok, { id: 'g3', name: ' a ', problemIds: ['P1'], origin: 'USER' }], ps);
    expect(dup['groups[2].name']).toContain('ซ้ำ');
    expect(dup['groups[2].problemIds']).toContain('หลายกลุ่ม');
    expect(validateGroups([...ok, { id: 'g4', name: 'C', problemIds: [], origin: 'USER' }], ps)['groups[2].problemIds']).toContain('ยังไม่มีปัญหา');
  });
});

describe('validateWeights / validateSelection (ขั้นที่ 4–5)', () => {
  it('น้ำหนักทุกหมวด 1–10 และเลือกต่างจากผลต้องมีเหตุผล', () => {
    const groups: ProblemGroup[] = [{ id: 'g1', name: 'A', problemIds: ['P1'], origin: 'USER' }];
    expect(validateWeights(groups, { g1: 5 })).toEqual({});
    expect(validateWeights(groups, { g1: 0 })['weights.g1']).toBeDefined();
    expect(validateWeights(groups, {})['weights.g1']).toBeDefined();
    expect(validateSelection([], '', 'g1').groupIds).toBeDefined();
    expect(validateSelection(['g1'], '', 'g1')).toEqual({});
    expect(validateSelection(['g2'], '  ', 'g1').reason).toContain('ต้องระบุเหตุผล');
    expect(validateSelection(['g1', 'g2'], 'เหตุผล', 'g1')).toEqual({});
  });
});

describe('validateRootCause / validateCauses (ขั้นที่ 6–7)', () => {
  it('ช่องหลักของแต่ละวิธีไม่ว่าง และ FMEA S/O/D ต้อง 1–10', () => {
    const base = { id: 'rc-1', source: null, category: null, cause: null, level: null, question: null, answer: null, failureMode: null, effect: null, severity: null, occurrence: null, detection: null, rpn: null };
    expect(validateRootCause(null).items).toBeDefined();
    expect(validateRootCause({ method: 'FISHBONE', items: [{ ...base, category: 'MAN', cause: 'x' }] })).toEqual({});
    expect(validateRootCause({ method: 'FISHBONE', items: [{ ...base, cause: 'x' }] })['items[0].category']).toBeDefined();
    expect(validateRootCause({ method: 'FIVE_WHYS', items: [{ ...base, question: 'ทำไม', answer: '' }] })['items[0].answer']).toBeDefined();
    const fmea = validateRootCause({ method: 'FMEA', items: [{ ...base, failureMode: 'f', cause: 'c', severity: 11, occurrence: 2, detection: null }] });
    expect(fmea['items[0].severity']).toBeDefined();
    expect(fmea['items[0].detection']).toBeDefined();
    expect(fmea['items[0].occurrence']).toBeUndefined();
  });

  it('ต้องยืนยันทั้ง Occurrence และ Escape', () => {
    const occ = { id: 'c1', text: 'a', kind: 'OCCURRENCE' as const, rootCauseItemId: null };
    expect(validateCauses([occ]).escape).toBeDefined();
    expect(validateCauses([occ, { ...occ, id: 'c2', kind: 'ESCAPE' }])).toEqual({});
  });
});

describe('validateActions / validateEffectiveness (ขั้นที่ 8–9)', () => {
  it('มาตรการต้องครบทุกช่องและกำหนดเสร็จไม่ย้อนหลัง; ตัวชี้วัดไม่ติดลบและวันที่ตรวจไม่อยู่ในอนาคต', () => {
    const a = { id: 'a1', title: 't', details: 'd', ownerId: 'u', dueDate: '2026-12-10', causeIds: ['c1'] };
    expect(validateActions([a], '2026-12-03')).toEqual({});
    const e = validateActions([{ ...a, details: '', dueDate: '2026-12-01', causeIds: [] }], '2026-12-03');
    expect(e['actions[0].details']).toBeDefined();
    expect(e['actions[0].dueDate']).toContain('ย้อนหลัง');
    expect(e['actions[0].causeIds']).toBeDefined();
    const m = { id: 'm1', metric: 'defect', before: 10, after: 2, lowerIsBetter: true };
    expect(validateEffectiveness([m], '2026-12-03', '2026-12-03')).toEqual({});
    expect(validateEffectiveness([{ ...m, after: -1 }], '2026-12-04', '2026-12-03')).toEqual({
      'measures[0].after': 'ค่าหลังต้องเป็นตัวเลขที่ไม่ติดลบ',
      checkedOn: 'วันที่ตรวจต้องไม่อยู่ในอนาคต',
    });
  });
});
