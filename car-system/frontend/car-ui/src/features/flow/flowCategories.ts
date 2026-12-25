import type { FlowListItem } from '../../api/flowTypes';
import type { CarLevel } from '../../api/types';
import { readStorageJson, writeStorageJson } from '../../lib/storage';
import { FLOW_STORAGE_KEYS } from './flowConstants';

export type FlowCategory = 'organization' | 'project' | 'product_service';

export interface FlowCategoryMeta {
  id: FlowCategory;
  route: string;
  title: string;
  emptyTitle: string;
  emptyHint: string;
  defaultLevel: CarLevel;
}

export const FLOW_CATEGORIES: Record<FlowCategory, FlowCategoryMeta> = {
  organization: {
    id: 'organization',
    route: '/flows/organization',
    title: 'CAR Organization Database',
    emptyTitle: 'ยังไม่มีข้อมูล CAR ในหมวด Organization',
    emptyHint: 'เริ่มต้นวิเคราะห์ปัญหาระดับองค์กร (หลายโครงการ หรือช่วงวันที่) ได้จากปุ่มด้านล่าง',
    defaultLevel: 'ORGANIZATION',
  },
  project: {
    id: 'project',
    route: '/flows/project',
    title: 'CAR Project Database',
    emptyTitle: 'ยังไม่มีข้อมูล CAR ในหมวด Project',
    emptyHint: 'เริ่มต้นวิเคราะห์ปัญหาระดับโครงการ (1 โครงการ) ได้จากปุ่มด้านล่าง',
    defaultLevel: 'PROJECT',
  },
  product_service: {
    id: 'product_service',
    route: '/flows/product-service',
    title: 'CAR Product & Service Database',
    emptyTitle: 'ยังไม่มีข้อมูล CAR ในหมวด Product & Service',
    emptyHint: 'เริ่มต้นบันทึกและวิเคราะห์ปัญหาสำหรับหมวด Product & Service ได้จากปุ่มด้านล่าง',
    defaultLevel: 'PROJECT',
  },
};

export const FLOW_CATEGORY_LIST: readonly FlowCategoryMeta[] = [
  FLOW_CATEGORIES.organization,
  FLOW_CATEGORIES.project,
  FLOW_CATEGORIES.product_service,
];

export function parseFlowCategory(raw: string | null | undefined): FlowCategory {
  if (raw === 'project') return 'project';
  if (raw === 'product_service' || raw === 'product-service') return 'product_service';
  return 'organization';
}

export function loadProductServiceFlowIds(): Set<string> {
  const parsed = readStorageJson(FLOW_STORAGE_KEYS.productServiceIds);
  if (!Array.isArray(parsed)) return new Set();
  return new Set(parsed.filter((item): item is string => typeof item === 'string'));
}

export function markProductServiceFlow(flowId: string): void {
  const ids = loadProductServiceFlowIds();
  ids.add(flowId);
  writeStorageJson(FLOW_STORAGE_KEYS.productServiceIds, [...ids]);
}

export function unmarkProductServiceFlow(flowId: string): void {
  const ids = loadProductServiceFlowIds();
  if (!ids.delete(flowId)) return;
  writeStorageJson(FLOW_STORAGE_KEYS.productServiceIds, [...ids]);
}

export function resolveFlowCategory(flow: Pick<FlowListItem, 'id' | 'level'>): FlowCategory {
  if (loadProductServiceFlowIds().has(flow.id)) return 'product_service';
  return flow.level === 'ORGANIZATION' ? 'organization' : 'project';
}

/**
 * กรองรายการ CAR Flow แบบแยกหมวดอย่างเคร่งครัด (ไม่ซ้ำซ้อนกันระหว่าง 3 Database).
 */
export function filterFlowsByCategory(
  flows: readonly FlowListItem[],
  category: FlowCategory,
): FlowListItem[] {
  const productServiceIds = loadProductServiceFlowIds();
  switch (category) {
    case 'organization':
      return flows.filter((f) => f.level === 'ORGANIZATION' && !productServiceIds.has(f.id));
    case 'project':
      return flows.filter((f) => f.level === 'PROJECT' && !productServiceIds.has(f.id));
    case 'product_service':
      return flows.filter((f) => productServiceIds.has(f.id));
  }
}
