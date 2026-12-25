import type {
  FishboneCategory,
  FlowDetail,
  RootCauseItem,
} from '../../../../api/flowTypes';
import { readStorageJson, writeStorageJson } from '../../../../lib/storage';
import { loadSelectedTechniques } from '../../analysisTechniques';
import { FLOW_STORAGE_KEYS } from '../../flowConstants';
import { calculateEffortManDays } from '../../fmeaUtils';
import {
  loadFmeaScores,
  saveFmeaScores,
  type FmeaScoresMap,
} from '../step4/step4Storage';
import { emitWorkspaceChanged } from '../../workspaceSyncBus';
import {
  FISHBONE_BRANCH_ORDER,
  type CarInformationState,
  type CarSummaryDetailRow,
  type CarTeamMemberRow,
  type FishboneBranch,
  type FishboneByGroup,
  type FishboneDiagramState,
  type FishboneSubCause,
  type FiveWhysState,
  type FiveWhysStepItem,
  type FmeaTableRow,
  type SummaryActionLevel,
  type SummaryActionStatus,
} from './types';

export {
  FISHBONE_BRANCH_ORDER,
  type CarInformationState,
  type CarSummaryDetailRow,
  type CarTeamMemberRow,
  type FishboneBranch,
  type FishboneByGroup,
  type FishboneDiagramState,
  type FishboneSubCause,
  type FiveWhysState,
  type FiveWhysStepItem,
  type FmeaTableRow,
  type SummaryActionLevel,
  type SummaryActionStatus,
};

const FISHBONE_KEY = FLOW_STORAGE_KEYS.step6Fishbone;
const FIVE_WHYS_KEY = FLOW_STORAGE_KEYS.step6FiveWhys;
const FMEA_KEY = FLOW_STORAGE_KEYS.step6Fmea;
const FISHBONE_DETAILS_KEY = FLOW_STORAGE_KEYS.step6FishboneDetails;
const FIVE_WHYS_DETAILS_KEY = FLOW_STORAGE_KEYS.step6FiveWhysDetails;
const CAR_INFO_KEY = FLOW_STORAGE_KEYS.step6CarInfo;

/**
 * รายการหมวดปัญหาที่เลือกจากขั้นที่ 5 (fallback เป็นกลุ่มทั้งหมดหากยังไม่เลือก).
 */
export function getSelectedProblemCategories(flow: FlowDetail): { groupId: string; name: string }[] {
  const selectedIds = flow.selection?.groupIds?.length
    ? flow.selection.groupIds
    : flow.selection?.groupId
      ? [flow.selection.groupId]
      : [];

  const resolved = selectedIds
    .map((id) => {
      const group = flow.groups.find((g) => g.id === id);
      return group ? { groupId: group.id, name: group.name } : { groupId: id, name: id };
    });

  if (resolved.length > 0) return resolved;
  if (flow.groups.length > 0) {
    return flow.groups.map((g) => ({ groupId: g.id, name: g.name }));
  }
  return [{ groupId: 'default', name: flow.title || 'ปัญหาหลัก' }];
}

interface CategoryTopicTemplate {
  keywords: readonly string[];
  fishbone: Partial<Record<FishboneCategory, string>>;
  fiveWhys: readonly string[];
}

const CATEGORY_TOPIC_TEMPLATES: readonly CategoryTopicTemplate[] = [
  {
    keywords: ['requirement', 'ข้อกำหนด', 'ความต้องการ', 'scope', 'ขอบเขต', 'srs'],
    fishbone: {
      MAN: 'ผู้เกี่ยวข้องฝั่งลูกค้าและทีมพัฒนาไม่ได้ร่วมทบทวนความต้องการครบทุกมุม',
      METHOD: 'ไม่มีขั้นตอนยืนยันและ sign-off ความต้องการก่อนเริ่มพัฒนา',
      MATERIAL: 'เอกสารความต้องการขาดเกณฑ์การยอมรับ (Acceptance Criteria) ที่ชัดเจน',
      MEASUREMENT: 'ไม่ได้ติดตามจำนวนครั้งที่มีการเปลี่ยนแปลงความต้องการหลัง sign-off',
    },
    fiveWhys: [
      'ความต้องการที่ส่งมอบให้ทีมพัฒนาไม่ครบถ้วนและตีความได้หลายแบบ',
      'เอกสาร Requirement ไม่ได้ระบุเกณฑ์การยอมรับและกรณีขอบเขตให้ชัดเจน',
      'ไม่มีขั้นตอนการทบทวนร่วมกับลูกค้าและทีม QA ก่อนอนุมัติ',
      'ยังไม่มี Checklist มาตรฐานสำหรับการตรวจสอบความครบถ้วนของ Requirement',
      'องค์กรยังไม่ได้กำหนดมาตรฐานการทำ Requirement Review & Sign-off เป็นข้อบังคับก่อนเริ่มงาน',
    ],
  },
  {
    keywords: ['config', 'configuration', 'ตั้งค่า', 'deploy', 'release', 'ติดตั้ง', 'ปล่อย', 'environment', 'server'],
    fishbone: {
      MACHINE: 'ค่าคอนฟิกและสภาพแวดล้อมระหว่าง Test กับ Production ไม่ตรงกัน',
      METHOD: 'ขั้นตอนการตั้งค่าและ Deploy ทำด้วยมือและไม่มี Deployment Checklist',
      MATERIAL: 'ไฟล์ตั้งค่า (Config) ไม่ได้ถูกควบคุมเวอร์ชันแยกตามสภาพแวดล้อม',
      ENVIRONMENT: 'ช่วงเวลาที่อนุมัติให้ Deploy จำกัดและมีงานซ้อนกันหลายระบบ',
    },
    fiveWhys: [
      'ระบบเกิดข้อผิดพลาดหลังติดตั้งเนื่องจากการตั้งค่า (Configuration) ไม่ถูกต้อง',
      'การแก้ไขค่าคอนฟิกก่อน Deploy ทำด้วยมือโดยไม่มีการตรวจสอบซ้ำ',
      'ไม่มีไฟล์แม่แบบหรือระบบจัดการ Configuration แยกตาม Environment อย่างเป็นระบบ',
      'ขาดขั้นตอนทดสอบความถูกต้องของค่าคอนฟิกใน Staging ก่อนขึ้น Production',
      'องค์กรยังไม่มีมาตรฐาน Configuration Management และ Automated Deployment Checklist',
    ],
  },
  {
    keywords: ['test', 'ทดสอบ', 'defect', 'bug', 'ข้อบกพร่อง', 'uat', 'qa', 'หลุด', 'regression'],
    fishbone: {
      METHOD: 'กรณีทดสอบ (Test Case) ไม่ครอบคลุมเส้นทางผิดปกติและกรณีขอบ',
      MACHINE: 'ยังไม่มีการทดสอบอัตโนมัติ (Automated Test) ใน CI/CD Pipeline',
      MEASUREMENT: 'ไม่ได้วัด Test Coverage และ Defect Escape Rate ก่อนส่งมอบ',
      MAN: 'ขาดการทบทวน Test Case ร่วมกับนักพัฒนาและผู้ใช้งานก่อนทดสอบ',
    },
    fiveWhys: [
      'พบข้อบกพร่อง (Defect) หลุดไปถึงขั้นตอน UAT หรือผู้ใช้งานจริง',
      'ชุดกรณีทดสอบไม่ครอบคลุมเงื่อนไขการใช้งานจริงและผลกระทบด้าน Regression',
      'ทีมไม่ได้อัปเดต Test Case ให้สอดคล้องกับการเปลี่ยนแปลงของระบบ',
      'ไม่มีการทำ Regression Test อัตโนมัติก่อนปล่อยเวอร์ชันใหม่',
      'องค์กรยังไม่มีเกณฑ์ควบคุมคุณภาพ (Exit Criteria) และมาตรฐานการทดสอบก่อนส่งมอบ',
    ],
  },
  {
    keywords: ['review', 'peer', 'code', 'ทบทวน', 'ตรวจโค้ด'],
    fishbone: {
      METHOD: 'ไม่มี Peer Review Checklist และเกณฑ์อนุมัติก่อน Merge โค้ด',
      MAN: 'ผู้ทบทวนมีเวลาจำกัดจึงตรวจสอบเฉพาะภาพรวม ไม่ได้ตรวจเงื่อนไขขอบ',
      MACHINE: 'ไม่ได้ตั้งค่า Branch Protection และ Static Code Analysis อัตโนมัติ',
      MEASUREMENT: 'ไม่ได้เก็บสถิติข้อบกพร่องที่พบจากการทำ Peer Review',
    },
    fiveWhys: [
      'โค้ดที่มีข้อผิดพลาดถูก Merge เข้าสาขาหลักโดยไม่ถูกตรวจพบ',
      'ไม่ได้ทำการทบทวนโค้ด (Peer Review) อย่างละเอียดก่อน Merge',
      'ไม่มี Checklist มาตรฐานสำหรับตรวจสอบคุณภาพโค้ดและจุดเสี่ยง',
      'ระบบ Repository ไม่ได้บังคับให้มีผู้ทบทวนอนุมัติก่อน Merge',
      'องค์กรยังไม่ได้กำหนดมาตรฐานและเครื่องมือควบคุมกระบวนการ Peer Review',
    ],
  },
  {
    keywords: ['schedule', 'กำหนดการ', 'ล่าช้า', 'delay', 'ประมาณการ', 'estimate', 'plan', 'แผน'],
    fishbone: {
      METHOD: 'การประมาณการงานไม่ได้อ้างอิงข้อมูลจริงจากโครงการที่ผ่านมา',
      MAN: 'ทรัพยากรบุคคลถูกแบ่งไปดูแลหลายโครงการพร้อมกันจนเกิดคอขวด',
      MEASUREMENT: 'ไม่ได้ติดตามความคืบหน้าเทียบแผน (Planned vs Actual) เป็นรายสัปดาห์',
      ENVIRONMENT: 'มีงานแทรกด่วนเข้ามาโดยไม่ได้ประเมินผลกระทบต่อแผนงานเดิม',
    },
    fiveWhys: [
      'งานส่งมอบล่าช้ากว่ากำหนดการที่วางแผนไว้',
      'การประเมินระยะเวลาและกำลังคนต่ำกว่าปริมาณงานจริง',
      'ไม่ได้ใช้ข้อมูลประวัติ (Historical Data) และความเสี่ยงประกอบการประมาณการ',
      'ไม่มีการติดตามและแจ้งเตือนความคลาดเคลื่อนของแผนงานตั้งแต่ระยะต้น',
      'องค์กรยังไม่มีมาตรฐานการประมาณการและกระบวนการควบคุมแผนงานที่สม่ำเสมอ',
    ],
  },
  {
    keywords: ['doc', 'เอกสาร', 'manual', 'คู่มือ', 'release note'],
    fishbone: {
      MATERIAL: 'เอกสารและ Release Note ไม่ได้อัปเดตให้ตรงกับการแก้ไขล่าสุด',
      METHOD: 'ไม่ได้กำหนดให้การอัปเดตเอกสารเป็นส่วนหนึ่งของ Definition of Done',
      MAN: 'ไม่ได้ระบุผู้รับผิดชอบในการตรวจสอบและอนุมัติเอกสารก่อนส่งมอบ',
      MEASUREMENT: 'ไม่มีการตรวจสอบความครบถ้วนของเอกสารก่อนปิดรอบส่งมอบ',
    },
    fiveWhys: [
      'เอกสารประกอบระบบไม่ครบถ้วนหรือไม่ตรงกับการทำงานจริง',
      'ทีมไม่ได้ปรับปรุงเอกสารควบคู่ไปกับการแก้ไขโค้ด',
      'การจัดทำเอกสารถูกเลื่อนไปทำช่วงท้ายก่อนส่งมอบเมื่อเวลาจำกัด',
      'ไม่มีรายการตรวจสอบความครบถ้วนของเอกสารในขั้นตอน Release',
      'องค์กรยังไม่ได้ผูกการส่งมอบเอกสารเป็นเงื่อนไขบังคับก่อนปิดงาน',
    ],
  },
  {
    keywords: ['support', 'sla', 'ลูกค้า', 'ticket', 'บริการ', 'print', 'ใบเสร็จ'],
    fishbone: {
      METHOD: 'ไม่มีขั้นตอนคัดกรองและส่งต่อปัญหาตามระดับความเร่งด่วน (SLA)',
      MACHINE: 'ขาดระบบแจ้งเตือนเมื่อรายการปัญหาใกล้ครบกำหนดเวลา SLA',
      MAN: 'ความรู้ในการแก้ไขปัญหาเฉพาะทางกระจุกตัวอยู่ที่บุคคลบางคน',
      MATERIAL: 'ไม่มีฐานความรู้ (Knowledge Base) สำหรับปัญหาที่เกิดซ้ำบ่อย',
    },
    fiveWhys: [
      'การแก้ไขปัญหาและการตอบสนองต่อผู้ใช้งานใช้เวลานานกว่าเกณฑ์ที่กำหนด',
      'ไม่มีการจัดลำดับความสำคัญและส่งต่อปัญหาไปยังผู้เชี่ยวชาญได้ทันท่วงที',
      'ขาดคู่มือและฐานความรู้สำหรับแก้ไขปัญหาที่พบบ่อย',
      'ไม่มีระบบติดตามและแจ้งเตือนสถานะงานค้างแบบเรียลไทม์',
      'องค์กรยังไม่ได้วางมาตรฐานการจัดการเหตุขัดข้องและการติดตาม SLA อย่างเป็นระบบ',
    ],
  },
];

function findTopicTemplate(categoryName: string, problemNames: readonly string[]): CategoryTopicTemplate | null {
  const haystack = `${categoryName} ${problemNames.join(' ')}`.toLowerCase();
  for (const tpl of CATEGORY_TOPIC_TEMPLATES) {
    if (tpl.keywords.some((kw) => haystack.includes(kw))) {
      return tpl;
    }
  }
  return null;
}

function getGroupProblemNames(flow: FlowDetail, groupId: string): string[] {
  const group = flow.groups.find((g) => g.id === groupId);
  if (!group) return [];
  const ids = new Set(group.problemIds);
  return flow.problems.filter((p) => ids.has(p.id)).map((p) => p.name).filter((n) => n.trim().length > 0);
}

export function createFishboneDiagramFromItems(
  groupId: string,
  categoryName: string,
  items: readonly RootCauseItem[],
  options?: { useProvidedItems?: boolean; problemNames?: readonly string[] },
): FishboneDiagramState {
  const problemNames = options?.problemNames ?? [];
  const byCategory = new Map<FishboneCategory, FishboneSubCause[]>();

  if (options?.useProvidedItems && items.length > 0) {
    items.forEach((it, idx) => {
      const cat: FishboneCategory = it.category ?? 'METHOD';
      const text = (it.cause ?? '').trim();
      if (!text) return;
      const list = byCategory.get(cat) ?? [];
      list.push({
        id: `${groupId}-${cat}-${String(idx + 1)}`,
        text,
        highlighted: idx === 0,
      });
      byCategory.set(cat, list);
    });
  } else if (items.length > 0) {
    const tpl = findTopicTemplate(categoryName, problemNames);
    const sampleProblem = problemNames[0] ?? categoryName;
    const genericByCat: Record<FishboneCategory, string> = {
      MAN: `ผู้ปฏิบัติงานยังขาดความเข้าใจหรือแนวทางปฏิบัติที่ชัดเจนในเรื่อง ${categoryName}`,
      MACHINE: `เครื่องมือหรือระบบสนับสนุนยังไม่ช่วยป้องกันปัญหาด้าน ${categoryName}`,
      MATERIAL: `ข้อมูลหรือเอกสารตั้งต้นสำหรับ ${sampleProblem} ไม่ครบถ้วน`,
      METHOD: `ขั้นตอนการปฏิบัติงานและการตรวจสอบด้าน ${categoryName} ยังไม่เป็นมาตรฐาน`,
      MEASUREMENT: `ยังไม่มีตัวชี้วัดที่ช่วยตรวจพบปัญหา ${categoryName} ได้ตั้งแต่ต้น`,
      ENVIRONMENT: `ข้อจำกัดด้านเวลาและการประสานงานส่งผลให้เกิดปัญหา ${categoryName}`,
    };

    FISHBONE_BRANCH_ORDER.forEach(({ category }, idx) => {
      const text = tpl?.fishbone[category] ?? genericByCat[category];
      byCategory.set(category, [
        {
          id: `${groupId}-${category}-1`,
          text,
          highlighted: idx === 3, // default highlight METHOD
        },
      ]);
    });
  }

  return {
    groupId,
    categoryName,
    effectText: categoryName,
    branches: FISHBONE_BRANCH_ORDER.map(({ category, defaultLabel, side }) => ({
      id: `${groupId}-branch-${category}`,
      side,
      category,
      label: defaultLabel,
      causes: byCategory.get(category) ?? [],
    })),
  };
}

export function loadFishboneDiagrams(flow: FlowDetail, fallbackItems: readonly RootCauseItem[]): FishboneByGroup {
  const categories = getSelectedProblemCategories(flow);
  const parsed = readStorageJson(`${FISHBONE_KEY}${flow.id}`);
  const stored: FishboneByGroup =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as FishboneByGroup)
      : {};

  const out: FishboneByGroup = {};
  categories.forEach((cat, idx) => {
    const existing = stored[cat.groupId];
    if (existing) {
      out[cat.groupId] = {
        ...existing,
        branches: existing.branches.map((b, bIdx) => {
          const rawSide: unknown = (b as { side?: unknown }).side;
          const side: 'top' | 'bottom' =
            rawSide === 'top' || rawSide === 'bottom'
              ? rawSide
              : FISHBONE_BRANCH_ORDER.find((def) => def.category === b.category)?.side ?? (bIdx % 2 === 0 ? 'top' : 'bottom');
          return {
            ...b,
            id: b.id || `${cat.groupId}-branch-${b.category}-${String(bIdx)}`,
            side,
          };
        }),
      };
    } else {
      const problemNames = getGroupProblemNames(flow, cat.groupId);
      out[cat.groupId] = createFishboneDiagramFromItems(cat.groupId, cat.name, fallbackItems, {
        useProvidedItems: idx === 0 && categories.length === 1 && fallbackItems.length > 0,
        problemNames,
      });
    }
  });
  return out;
}

export function saveFishboneDiagrams(flowId: string, diagrams: FishboneByGroup): void {
  writeStorageJson(`${FISHBONE_KEY}${flowId}`, diagrams);
  emitWorkspaceChanged(flowId);
}

export function fishboneDiagramsToRootCauseItems(diagrams: FishboneByGroup): RootCauseItem[] {
  const out: RootCauseItem[] = [];
  for (const diagram of Object.values(diagrams)) {
    for (const branch of diagram.branches) {
      for (const sub of branch.causes) {
        if (!sub.text.trim()) continue;
        out.push({
          id: sub.id,
          source: 'USER_EDITED',
          category: branch.category,
          cause: `[${diagram.categoryName}] ${sub.text.trim()}`,
          level: null,
          question: null,
          answer: null,
          failureMode: null,
          effect: null,
          severity: null,
          occurrence: null,
          detection: null,
          rpn: null,
        });
      }
    }
  }
  return out;
}

function createFiveWhysEntryForCategory(
  groupId: string,
  categoryName: string,
  problemNames: readonly string[],
  providedItems?: readonly RootCauseItem[],
): { problemStatement: string; steps: FiveWhysStepItem[] } {
  if (providedItems && providedItems.length > 0) {
    return {
      problemStatement: categoryName,
      steps: providedItems.map((it, idx) => ({
        id: `${groupId}-${it.id || `why-${String(idx + 1)}`}`,
        question: it.question ?? `ทำไมถึงเกิดเหตุการณ์ในขั้นที่ ${String(idx + 1)}?`,
        answer: it.answer ?? '',
      })),
    };
  }
  const tpl = findTopicTemplate(categoryName, problemNames);
  const sampleProblem = problemNames[0] ?? categoryName;
  const answers = tpl?.fiveWhys ?? [
    `เกิดปัญหาซ้ำในหมวด ${categoryName} (${sampleProblem})`,
    `ยังไม่มีการตรวจสอบความถูกต้องก่อนส่งมอบงานในส่วน ${categoryName}`,
    `แนวทางการปฏิบัติงานในเรื่อง ${categoryName} ยังไม่ชัดเจนและต่างคนต่างทำ`,
    `ยังไม่มี Checklist หรือมาตรฐานควบคุมคุณภาพเฉพาะด้าน ${categoryName}`,
    `องค์กรยังไม่ได้กำหนดมาตรฐานและการทบทวนกระบวนการด้าน ${categoryName} อย่างสม่ำเสมอ`,
  ];
  return {
    problemStatement: categoryName,
    steps: answers.map((answer, idx) => ({
      id: `${groupId}-why-${String(idx + 1)}`,
      question: `ทำไม? (ขั้นที่ ${String(idx + 1)})`,
      answer,
    })),
  };
}

export function createFiveWhysFromItems(flow: FlowDetail, items: readonly RootCauseItem[]): FiveWhysState {
  const categories = getSelectedProblemCategories(flow);
  const byGroup: Record<string, { problemStatement: string; steps: FiveWhysStepItem[] }> = {};
  categories.forEach((cat, idx) => {
    const problemNames = getGroupProblemNames(flow, cat.groupId);
    byGroup[cat.groupId] = createFiveWhysEntryForCategory(
      cat.groupId,
      cat.name,
      problemNames,
      idx === 0 && categories.length === 1 && items.length > 0 ? items : undefined,
    );
  });
  const firstCat = categories[0];
  const firstEntry = firstCat ? byGroup[firstCat.groupId] : undefined;
  return {
    problemStatement: firstEntry?.problemStatement ?? flow.title,
    steps:
      firstEntry?.steps ??
      Array.from({ length: 5 }, (_, idx) => ({
        id: `why-${String(idx + 1)}`,
        question: `ทำไม? (ขั้นที่ ${String(idx + 1)})`,
        answer: '',
      })),
    byGroup,
  };
}

export function loadFiveWhysState(flow: FlowDetail, fallbackItems: readonly RootCauseItem[]): FiveWhysState {
  const categories = getSelectedProblemCategories(flow);
  const parsed = readStorageJson(`${FIVE_WHYS_KEY}${flow.id}`);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.problemStatement === 'string' && Array.isArray(rec.steps)) {
      const existingByGroup =
        rec.byGroup && typeof rec.byGroup === 'object' && !Array.isArray(rec.byGroup)
          ? (rec.byGroup as Record<string, { problemStatement: string; steps: FiveWhysStepItem[] }>)
          : undefined;
      const byGroup: Record<string, { problemStatement: string; steps: FiveWhysStepItem[] }> = {};
      categories.forEach((cat, idx) => {
        const existingEntry = existingByGroup?.[cat.groupId];
        if (existingEntry) {
          byGroup[cat.groupId] = existingEntry;
        } else if (idx === 0 && !existingByGroup) {
          byGroup[cat.groupId] = {
            problemStatement: cat.name,
            steps: rec.steps as FiveWhysStepItem[],
          };
        } else {
          byGroup[cat.groupId] = createFiveWhysEntryForCategory(
            cat.groupId,
            cat.name,
            getGroupProblemNames(flow, cat.groupId),
          );
        }
      });
      return {
        problemStatement: rec.problemStatement,
        steps: rec.steps as FiveWhysStepItem[],
        byGroup,
      };
    }
  }
  return createFiveWhysFromItems(flow, fallbackItems);
}

export function saveFiveWhysState(flowId: string, state: FiveWhysState): void {
  writeStorageJson(`${FIVE_WHYS_KEY}${flowId}`, state);
  emitWorkspaceChanged(flowId);
}

export function fiveWhysToRootCauseItems(state: FiveWhysState): RootCauseItem[] {
  const entries = state.byGroup ? Object.values(state.byGroup) : [{ problemStatement: state.problemStatement, steps: state.steps }];
  const out: RootCauseItem[] = [];
  for (const entry of entries) {
    entry.steps
      .filter((s) => s.answer.trim().length > 0)
      .forEach((s, idx) => {
        out.push({
          id: s.id,
          source: 'USER_EDITED',
          category: null,
          cause: null,
          level: idx + 1,
          question: s.question.trim() || `Why ${String(idx + 1)}?`,
          answer: entry.problemStatement ? `[${entry.problemStatement}] ${s.answer.trim()}` : s.answer.trim(),
          failureMode: null,
          effect: null,
          severity: null,
          occurrence: null,
          detection: null,
          rpn: null,
        });
      });
  }
  return out;
}

export function resolveRowGroupId(flow: FlowDetail, row: Pick<FmeaTableRow, 'groupId' | 'processStep'>): string | undefined {
  if (row.groupId && flow.groups.some((g) => g.id === row.groupId)) {
    return row.groupId;
  }
  const normalized = row.processStep.trim().toLowerCase();
  if (!normalized) return undefined;
  return flow.groups.find((g) => g.name.trim().toLowerCase() === normalized)?.id;
}

export function isFmeaSelectedInStep4(flowId: string): boolean {
  return loadSelectedTechniques(flowId).includes('FMEA');
}

export function applyStep4ScoresToFmeaRows(
  flow: FlowDetail,
  rows: readonly FmeaTableRow[],
  step4Scores: FmeaScoresMap,
): { rows: FmeaTableRow[]; synced: boolean } {
  let synced = false;
  const updated = rows.map((row) => {
    const groupId = resolveRowGroupId(flow, row);
    const entry = groupId ? step4Scores[groupId] : undefined;
    if (!entry) return groupId ? { ...row, groupId } : row;
    const hasAny =
      entry.severity !== null ||
      entry.occurrence !== null ||
      entry.detection !== null ||
      Boolean(entry.processActivity && entry.processActivity.trim() !== '');
    if (hasAny) synced = true;
    return {
      ...row,
      groupId,
      processActivity:
        entry.processActivity !== undefined && entry.processActivity !== ''
          ? entry.processActivity
          : (row.processActivity ?? ''),
      severity: entry.severity ?? row.severity,
      occurrence: entry.occurrence ?? row.occurrence,
      detection: entry.detection ?? row.detection,
    };
  });
  return { rows: updated, synced };
}

export function syncFmeaRowsToStep4(flow: FlowDetail, rows: readonly FmeaTableRow[]): void {
  if (!isFmeaSelectedInStep4(flow.id)) return;
  const current = loadFmeaScores(flow.id);
  const next: FmeaScoresMap = { ...current };
  let changed = false;
  for (const row of rows) {
    const groupId = resolveRowGroupId(flow, row);
    if (!groupId) continue;
    const prev = next[groupId];
    const s = row.severity >= 1 ? row.severity : null;
    const o = row.occurrence >= 1 ? row.occurrence : null;
    const d = row.detection >= 1 ? row.detection : null;
    const activity = row.processActivity ?? '';
    if (
      !prev ||
      prev.severity !== s ||
      prev.occurrence !== o ||
      prev.detection !== d ||
      (prev.processActivity ?? '') !== activity
    ) {
      next[groupId] = {
        severity: s,
        occurrence: o,
        detection: d,
        processActivity: activity,
      };
      changed = true;
    }
  }
  if (changed) {
    saveFmeaScores(flow.id, next);
  }
}

export function createFmeaRowsFromItems(flow: FlowDetail, items: readonly RootCauseItem[]): FmeaTableRow[] {
  if (items.length === 0) return [];
  const categories = getSelectedProblemCategories(flow);
  const combinedCatName = categories.map((c) => c.name).join(' / ').toLowerCase();

  const rawRows: FmeaTableRow[] = categories.map((cat, idx) => {
    const it = items[idx] ?? items[items.length - 1];
    const rawFailureMode = (it?.failureMode ?? '').trim();
    const isCombinedFailureMode =
      categories.length > 1 && rawFailureMode.toLowerCase() === combinedCatName;

    return {
      id: it?.id ? `${it.id}-${cat.groupId}` : `fmea-${cat.groupId}-${String(idx + 1)}`,
      groupId: cat.groupId,
      processStep: cat.name,
      processActivity: '',
      failureMode: !rawFailureMode || isCombinedFailureMode ? cat.name : rawFailureMode,
      effect: it?.effect ?? '',
      severity: it?.severity ?? 5,
      cause: it?.cause ?? '',
      occurrence: it?.occurrence ?? 5,
      detection: it?.detection ?? 5,
      actionProposals: [],
    };
  });

  if (isFmeaSelectedInStep4(flow.id)) {
    return applyStep4ScoresToFmeaRows(flow, rawRows, loadFmeaScores(flow.id)).rows;
  }
  return rawRows;
}

export function loadFmeaRows(flow: FlowDetail, fallbackItems: readonly RootCauseItem[]): FmeaTableRow[] {
  const parsed = readStorageJson(`${FMEA_KEY}${flow.id}`);
  let baseRows: FmeaTableRow[] | null = Array.isArray(parsed) ? (parsed as FmeaTableRow[]) : null;

  const step4Active = isFmeaSelectedInStep4(flow.id);
  const step4Scores = step4Active ? loadFmeaScores(flow.id) : {};

  if (!baseRows) {
    baseRows = createFmeaRowsFromItems(flow, fallbackItems);
    // หากยังไม่มีแถว FMEA แต่ขั้นที่ 4 มีการประเมิน FMEA ไว้แล้ว ให้สร้างแถวตั้งต้นจากหมวดที่เลือกในขั้นที่ 5
    if (baseRows.length === 0 && step4Active && Object.keys(step4Scores).length > 0) {
      const categories = getSelectedProblemCategories(flow);
      baseRows = categories
        .filter((cat) => Boolean(step4Scores[cat.groupId]))
        .map((cat) => {
          const entry = step4Scores[cat.groupId];
          return {
            id: `fmea-sync-${cat.groupId}`,
            groupId: cat.groupId,
            processStep: cat.name,
            processActivity: entry?.processActivity ?? '',
            failureMode: '',
            effect: '',
            severity: entry?.severity ?? 5,
            cause: '',
            occurrence: entry?.occurrence ?? 5,
            detection: entry?.detection ?? 5,
            actionProposals: [],
          };
        });
    }
  }

  if (step4Active && Object.keys(step4Scores).length > 0) {
    return applyStep4ScoresToFmeaRows(flow, baseRows, step4Scores).rows;
  }
  return baseRows;
}

export function saveFmeaRows(flowId: string, rows: readonly FmeaTableRow[]): void {
  writeStorageJson(`${FMEA_KEY}${flowId}`, rows);
  emitWorkspaceChanged(flowId);
}

export function fmeaRowsToRootCauseItems(rows: readonly FmeaTableRow[]): RootCauseItem[] {
  return rows.map((row) => ({
    id: row.id,
    source: 'USER_EDITED',
    category: null,
    cause: row.cause.trim(),
    level: null,
    question: null,
    answer: null,
    failureMode: row.failureMode.trim(),
    effect: row.effect.trim(),
    severity: row.severity,
    occurrence: row.occurrence,
    detection: row.detection,
    rpn: row.severity * row.occurrence * row.detection,
  }));
}

function defaultActionLevel(flow: FlowDetail): SummaryActionLevel {
  return flow.level === 'ORGANIZATION' ? 'Organization' : 'Project';
}

export function buildInitialFishboneDetails(
  flow: FlowDetail,
  diagrams: FishboneByGroup,
): CarSummaryDetailRow[] {
  const level = defaultActionLevel(flow);
  const rows: CarSummaryDetailRow[] = [];

  for (const diagram of Object.values(diagrams)) {
    for (const branch of diagram.branches) {
      for (const sub of branch.causes) {
        if (sub.highlighted && sub.text.trim()) {
          rows.push({
            id: `fb-det-${sub.id}`,
            topic: diagram.effectText || diagram.categoryName,
            category: branch.label,
            rootCause: sub.text.trim(),
            solution: '',
            actionLevel: level,
            actionStatus: 'Open',
            actionDate: '',
            owner: '',
          });
        }
      }
    }
  }

  if (rows.length === 0) {
    const categories = getSelectedProblemCategories(flow);
    return categories.map((cat, idx) => ({
      id: `fb-det-init-${cat.groupId}-${String(idx + 1)}`,
      topic: cat.name,
      category: '',
      rootCause: '',
      solution: '',
      actionLevel: level,
      actionStatus: 'Open',
      actionDate: '',
      owner: '',
    }));
  }
  return rows;
}

export function buildInitialFiveWhysDetails(
  flow: FlowDetail,
  fiveWhys: FiveWhysState,
): CarSummaryDetailRow[] {
  const categories = getSelectedProblemCategories(flow);
  const level = defaultActionLevel(flow);
  if (fiveWhys.byGroup && categories.length > 0) {
    return categories.map((cat, idx) => {
      const entry = fiveWhys.byGroup?.[cat.groupId];
      const nonEmptySteps = (entry?.steps ?? []).filter((s) => s.answer.trim().length > 0);
      const lastAnswer = nonEmptySteps.at(-1)?.answer.trim() ?? '';
      return {
        id: `fw-det-${cat.groupId}-${String(idx + 1)}`,
        topic: entry?.problemStatement || cat.name,
        category: '5 Whys',
        rootCause: lastAnswer,
        solution: '',
        actionLevel: level,
        actionStatus: 'Open',
        actionDate: '',
        owner: '',
      };
    });
  }
  const nonEmptySteps = fiveWhys.steps.filter((s) => s.answer.trim().length > 0);
  const lastAnswer = nonEmptySteps.at(-1)?.answer.trim() ?? '';
  return [
    {
      id: `fw-det-1`,
      topic: fiveWhys.problemStatement || flow.title,
      category: '5 Whys',
      rootCause: lastAnswer,
      solution: '',
      actionLevel: level,
      actionStatus: 'Open',
      actionDate: '',
      owner: '',
    },
  ];
}

export function loadFishboneDetails(
  flow: FlowDetail,
  diagrams: FishboneByGroup,
): CarSummaryDetailRow[] {
  const parsed = readStorageJson(`${FISHBONE_DETAILS_KEY}${flow.id}`);
  if (Array.isArray(parsed)) return parsed as CarSummaryDetailRow[];
  return buildInitialFishboneDetails(flow, diagrams);
}

export function saveFishboneDetails(flowId: string, rows: readonly CarSummaryDetailRow[]): void {
  writeStorageJson(`${FISHBONE_DETAILS_KEY}${flowId}`, rows);
  emitWorkspaceChanged(flowId);
}

export function loadFiveWhysDetails(
  flow: FlowDetail,
  fiveWhys: FiveWhysState,
): CarSummaryDetailRow[] {
  const parsed = readStorageJson(`${FIVE_WHYS_DETAILS_KEY}${flow.id}`);
  if (Array.isArray(parsed)) return parsed as CarSummaryDetailRow[];
  return buildInitialFiveWhysDetails(flow, fiveWhys);
}

export function saveFiveWhysDetails(flowId: string, rows: readonly CarSummaryDetailRow[]): void {
  writeStorageJson(`${FIVE_WHYS_DETAILS_KEY}${flowId}`, rows);
  emitWorkspaceChanged(flowId);
}

export function defaultCarInformation(flow: FlowDetail): CarInformationState {
  const projectDisplay =
    flow.scope.projectCodes.length > 0
      ? flow.scope.projectCodes.join(', ')
      : flow.scope.mode === 'DATE_RANGE'
        ? `ช่วงวันที่ ${flow.scope.from ?? ''} ถึง ${flow.scope.to ?? ''}`
        : '';
  return {
    productProjectName: projectDisplay,
    carTopic: '',
    issueId: '',
    approvedBy: '',
    approvedDate: '',
    meetingDate: '',
    attendeesCount: '',
    durationMinutes: '',
    members: [{ id: 'tm-1', name: '', role: '' }],
  };
}

export function loadCarInformation(flow: FlowDetail): CarInformationState {
  const defaults = defaultCarInformation(flow);
  const parsed = readStorageJson(`${CAR_INFO_KEY}${flow.id}`);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    return {
      productProjectName:
        typeof rec.productProjectName === 'string' && rec.productProjectName.trim() !== ''
          ? rec.productProjectName
          : defaults.productProjectName,
      carTopic: typeof rec.carTopic === 'string' ? rec.carTopic : '',
      issueId: typeof rec.issueId === 'string' ? rec.issueId : '',
      approvedBy: typeof rec.approvedBy === 'string' ? rec.approvedBy : '',
      approvedDate: typeof rec.approvedDate === 'string' ? rec.approvedDate : '',
      meetingDate: typeof rec.meetingDate === 'string' ? rec.meetingDate : '',
      attendeesCount: typeof rec.attendeesCount === 'string' ? rec.attendeesCount : '',
      durationMinutes: typeof rec.durationMinutes === 'string' ? rec.durationMinutes : '',
      members: Array.isArray(rec.members)
        ? (rec.members as CarTeamMemberRow[])
        : defaults.members,
    };
  }
  return defaults;
}

export function saveCarInformation(flowId: string, state: CarInformationState): void {
  writeStorageJson(`${CAR_INFO_KEY}${flowId}`, state);
  emitWorkspaceChanged(flowId);
}

/**
 * คำนวณ CAR Effort (Man-days) = (จำนวนผู้เข้าประชุม × ระยะเวลา(นาที)) / (60 × 8) ปัดทศนิยมสูงสุด 3 ตำแหน่ง.
 */
export function calculateCarEffortManDays(attendeesCount: string, durationMinutes: string): string {
  const result = calculateEffortManDays(attendeesCount, durationMinutes);
  return result === null ? '—' : Number(result).toString();
}
