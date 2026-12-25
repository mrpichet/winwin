import { beforeEach, describe, expect, it } from 'vitest';
import { formatCarCode, formatProjectCodesLabel, type FlowListItem } from '../../api/flowTypes';
import {
  filterFlowsByCategory,
  markProductServiceFlow,
  parseFlowCategory,
  resolveFlowCategory,
  unmarkProductServiceFlow,
} from './flowCategories';

const SAMPLE_FLOWS: FlowListItem[] = [
  {
    id: 'f-proj',
    code: 'FLOW-2026-0001',
    title: 'Project CAR Sample',
    level: 'PROJECT',
    scopeLabel: 'โครงการ PRJ-A',
    completedStep: 5,
    updatedAt: '2026-12-01T00:00:00Z',
    version: 1,
    canEdit: true,
  },
  {
    id: 'f-org',
    code: 'FLOW-2026-0002',
    title: 'Organization CAR Sample',
    level: 'ORGANIZATION',
    scopeLabel: 'โครงการ PRJ-A, PRJ-B',
    completedStep: 9,
    updatedAt: '2026-12-02T00:00:00Z',
    version: 2,
    canEdit: true,
  },
  {
    id: 'f-ps',
    code: 'FLOW-2026-0003',
    title: 'Product & Service CAR Sample',
    level: 'PROJECT',
    scopeLabel: 'โครงการ PRJ-C',
    completedStep: 1,
    updatedAt: '2026-12-03T00:00:00Z',
    version: 0,
    canEdit: true,
  },
];

beforeEach(() => {
  window.localStorage.clear();
});

describe('flowCategories strict separation', () => {
  it('แยกข้อมูล Organization, Project และ Product & Service ออกจากกันอย่างเคร่งครัด', () => {
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'organization').map((f) => f.code)).toEqual(['FLOW-2026-0002']);
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'project').map((f) => f.code)).toEqual(['FLOW-2026-0001', 'FLOW-2026-0003']);
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'product_service')).toEqual([]);

    // เมื่อสร้าง/ระบุเป็น Product & Service จะแสดงเฉพาะใน Product & Service Database เท่านั้น
    markProductServiceFlow('f-ps');
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'organization').map((f) => f.code)).toEqual(['FLOW-2026-0002']);
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'project').map((f) => f.code)).toEqual(['FLOW-2026-0001']);
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'product_service').map((f) => f.code)).toEqual(['FLOW-2026-0003']);
    expect(resolveFlowCategory({ id: 'f-ps', level: 'PROJECT' })).toBe('product_service');

    unmarkProductServiceFlow('f-ps');
    expect(filterFlowsByCategory(SAMPLE_FLOWS, 'product_service')).toEqual([]);
  });

  it('parseFlowCategory แปลง query parameter ได้ถูกต้องและใช้ organization เป็นค่าเริ่มต้น', () => {
    expect(parseFlowCategory(null)).toBe('organization');
    expect(parseFlowCategory('organization')).toBe('organization');
    expect(parseFlowCategory('project')).toBe('project');
    expect(parseFlowCategory('product_service')).toBe('product_service');
    expect(parseFlowCategory('product-service')).toBe('product_service');
  });

  it('formatCarCode แปลง FLOW- เป็น CAR- และ formatProjectCodesLabel ตัดคำว่า โครงการ ออก', () => {
    expect(formatCarCode('FLOW-2026-0001')).toBe('CAR-2026-0001');
    expect(formatCarCode('CAR-2026-0002')).toBe('CAR-2026-0002');
    expect(formatProjectCodesLabel('โครงการ PRJ-GAMMA, PRJ-BETA, PRJ-ALPHA')).toBe('PRJ-GAMMA, PRJ-BETA, PRJ-ALPHA');
    expect(formatProjectCodesLabel('โครงการ PRJ-BETA')).toBe('PRJ-BETA');
  });
});
