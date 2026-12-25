import {
  saveFlowWorkspace,
  type FlowWorkspaceDto,
  type SelectedRcMethodDto,
  type WorkspaceSummaryDto,
} from '../../api/flowWorkspaceApi';
import { readStorageJson, writeStorageJson } from '../../lib/storage';
import { errorMessage } from '../../api/errors';
import { FLOW_STORAGE_KEYS } from './flowConstants';
import { emitAutoSaveStatus } from './useAutoSave';
import { subscribeWorkspaceChanged } from './workspaceSyncBus';
import type { CarLevel } from '../../api/types';
import {
  isAnalysisTechnique,
  loadSelectedTechniques,
  normalizeSelectedTechniques,
  saveSelectedTechniques,
} from './analysisTechniques';
import {
  markProductServiceFlow,
  resolveFlowCategory,
  unmarkProductServiceFlow,
} from './flowCategories';
import {
  defaultStep1Metadata,
  loadStep1Metadata,
  PROCESS_OPTIONS,
  saveStep1Metadata,
  type ProcessType,
} from './step1Metadata';
import {
  loadFmeaScores,
  loadHistogramSettings,
  loadParetoThreshold,
  loadPickAssignments,
  loadPrimaryTechnique,
  saveFmeaScores,
  saveHistogramSettings,
  saveParetoThreshold,
  savePickAssignments,
  savePrimaryTechnique,
  type PickQuadrant,
} from './steps/step4/step4Storage';
import type {
  CarInformationState,
  CarSummaryDetailRow,
  FishboneByGroup,
  FiveWhysState,
  FmeaTableRow,
} from './steps/step6/step6Storage';

interface ActiveFlowContext {
  level: CarLevel;
  projectCodes: readonly string[];
}

const activeContexts = new Map<string, ActiveFlowContext>();
const pendingTimers = new Map<string, number>();
let hydrating = false;

const VALID_PROCESSES = new Set<string>(PROCESS_OPTIONS);
const VALID_QUADRANTS = new Set<string>(['IMPLEMENT', 'CHALLENGE', 'POSSIBLE', 'KILL']);

function parseIntOrNull(value: string | undefined): number | null {
  if (!value || !value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/**
 * ลงทะเบียน flow ที่กำลังเปิดอยู่ เพื่อให้การแก้ไขใน Step 1/4/6 ถูก sync ลง SQL Server อัตโนมัติ.
 */
export function registerActiveFlowWorkspace(flowId: string, level: CarLevel, projectCodes: readonly string[]): void {
  activeContexts.set(flowId, { level, projectCodes: [...projectCodes] });
}

export function unregisterActiveFlowWorkspace(flowId: string): void {
  activeContexts.delete(flowId);
}

/**
 * นำข้อมูล summary จาก SQL Server มาเติมลง cache เพื่อให้ Dashboard แสดงตรงกันทุกเครื่อง.
 */
export function hydrateWorkspaceSummaries(
  summaries: Record<string, WorkspaceSummaryDto>,
  flows: readonly { id: string; level: CarLevel; scopeSummary?: string }[],
): void {
  hydrating = true;
  try {
    for (const flow of flows) {
      const summary = summaries[flow.id];
      if (!summary) continue;

      if (summary.categoryType === 'PRODUCT_SERVICE') {
        markProductServiceFlow(flow.id);
      } else if (summary.categoryType === 'ORGANIZATION' || summary.categoryType === 'PROJECT') {
        unmarkProductServiceFlow(flow.id);
      }

      const existingMeta = loadStep1Metadata(flow.id, flow.level, []);
      const nextMeta = {
        ...existingMeta,
        problemType:
          summary.problemType === 'SINGLE_PROBLEM' || summary.problemType === 'PROBLEM_COLLECTION'
            ? summary.problemType
            : existingMeta.problemType,
        process:
          summary.processCode && VALID_PROCESSES.has(summary.processCode)
            ? (summary.processCode as ProcessType)
            : existingMeta.process,
        product: summary.product ?? existingMeta.product ?? '',
        periodFrom: summary.periodFrom ?? existingMeta.periodFrom,
        periodTo: summary.periodTo ?? existingMeta.periodTo,
        singleProblemCategory: summary.singleProblemCategory ?? existingMeta.singleProblemCategory,
      };
      saveStep1Metadata(flow.id, nextMeta);

      if (summary.carMeetingDate) {
        const existingCarInfo = readStorageJson(`${FLOW_STORAGE_KEYS.step6CarInfo}${flow.id}`) as CarInformationState | null;
        writeStorageJson(`${FLOW_STORAGE_KEYS.step6CarInfo}${flow.id}`, {
          productProjectName: existingCarInfo?.productProjectName ?? '',
          carTopic: existingCarInfo?.carTopic ?? '',
          issueId: existingCarInfo?.issueId ?? '',
          approvedBy: existingCarInfo?.approvedBy ?? '',
          approvedDate: existingCarInfo?.approvedDate ?? '',
          meetingDate: summary.carMeetingDate,
          attendeesCount: existingCarInfo?.attendeesCount ?? '',
          durationMinutes: existingCarInfo?.durationMinutes ?? '',
          members: existingCarInfo?.members ?? [],
        });
      }
    }
  } finally {
    hydrating = false;
  }
}

/**
 * นำข้อมูล workspace เต็มของ flow จาก SQL Server มาเติมลง cache ก่อน render หน้า Step.
 */
export function hydrateFlowWorkspace(
  flowId: string,
  level: CarLevel,
  projectCodes: readonly string[],
  ws: FlowWorkspaceDto,
): void {
  hydrating = true;
  try {
    if (ws.categoryType === 'PRODUCT_SERVICE') {
      markProductServiceFlow(flowId);
    } else if (ws.categoryType === 'ORGANIZATION' || ws.categoryType === 'PROJECT') {
      unmarkProductServiceFlow(flowId);
    }

    const defaults = defaultStep1Metadata(level, projectCodes);
    const hasStep1FromServer =
      ws.problemType !== null ||
      ws.processCode !== null ||
      ws.product !== null ||
      ws.periodFrom !== null ||
      ws.periodTo !== null ||
      ws.singleProblemName !== null ||
      ws.singleProblemCategory !== null;

    if (hasStep1FromServer) {
      saveStep1Metadata(flowId, {
        problemType:
          level === 'ORGANIZATION'
            ? 'PROBLEM_COLLECTION'
            : ws.problemType === 'SINGLE_PROBLEM' || ws.problemType === 'PROBLEM_COLLECTION'
              ? ws.problemType
              : defaults.problemType,
        process:
          ws.processCode && VALID_PROCESSES.has(ws.processCode) ? (ws.processCode as ProcessType) : null,
        product: ws.product ?? '',
        selectedProjects: [...projectCodes],
        periodFrom: ws.periodFrom ?? '',
        periodTo: ws.periodTo ?? '',
        singleProblemName: ws.singleProblemName ?? '',
        singleProblemCategory: ws.singleProblemCategory ?? '',
        singleProblemDescription: ws.singleProblemDescription ?? '',
        singleProblemFrequency:
          ws.singleProblemFrequency !== null ? String(ws.singleProblemFrequency) : '1',
      });
    }

    saveSelectedTechniques(flowId, normalizeSelectedTechniques(ws.selectedTechniques));

    if (ws.primaryTechnique && isAnalysisTechnique(ws.primaryTechnique)) {
      savePrimaryTechnique(flowId, ws.primaryTechnique);
    }

    if (typeof ws.paretoThreshold === 'number' && Number.isInteger(ws.paretoThreshold) && ws.paretoThreshold >= 1 && ws.paretoThreshold <= 99) {
      saveParetoThreshold(flowId, ws.paretoThreshold);
    }

    if (
      ws.histogramBinWidth !== undefined ||
      ws.histogramBinMin !== undefined ||
      ws.histogramBinMax !== undefined
    ) {
      saveHistogramSettings(flowId, {
        binWidth: typeof ws.histogramBinWidth === 'number' && ws.histogramBinWidth > 0 ? ws.histogramBinWidth : null,
        binMin: typeof ws.histogramBinMin === 'number' && Number.isFinite(ws.histogramBinMin) ? ws.histogramBinMin : null,
        binMax: typeof ws.histogramBinMax === 'number' && Number.isFinite(ws.histogramBinMax) ? ws.histogramBinMax : null,
      });
    }

    if (Object.keys(ws.step4FmeaScores).length > 0) {
      const normalizedScores = Object.fromEntries(
        Object.entries(ws.step4FmeaScores).map(([k, v]) => [
          k,
          {
            severity: v.severity,
            occurrence: v.occurrence,
            detection: v.detection,
            processActivity: v.processActivity ?? '',
          },
        ]),
      );
      saveFmeaScores(flowId, normalizedScores);
    }

    if (Object.keys(ws.step4PickAssignments).length > 0) {
      const pickMap: Record<string, PickQuadrant> = {};
      for (const [k, v] of Object.entries(ws.step4PickAssignments)) {
        if (VALID_QUADRANTS.has(v)) {
          pickMap[k] = v as PickQuadrant;
        }
      }
      savePickAssignments(flowId, pickMap);
    }

    if (ws.carInfo) {
      const carInfo: CarInformationState = {
        productProjectName: ws.carInfo.productProjectName,
        carTopic: ws.carInfo.carTopic,
        issueId: ws.carInfo.issueId,
        approvedBy: ws.carInfo.approvedBy ?? '',
        approvedDate: ws.carInfo.approvedDate ?? '',
        meetingDate: ws.carInfo.meetingDate,
        attendeesCount: ws.carInfo.attendeesCount !== null ? String(ws.carInfo.attendeesCount) : '',
        durationMinutes: ws.carInfo.durationMinutes !== null ? String(ws.carInfo.durationMinutes) : '',
        members: ws.carInfo.members,
      };
      writeStorageJson(`${FLOW_STORAGE_KEYS.step6CarInfo}${flowId}`, carInfo);
    }

    if (ws.selectedRcMethods.length > 0) {
      writeStorageJson(
        `${FLOW_STORAGE_KEYS.step6Methods}${flowId}`,
        ws.selectedRcMethods.map((m) => m.method),
      );
      const metaMap: Record<string, { generator: string; note: string | null; generatedAt: string | null }> = {};
      for (const m of ws.selectedRcMethods) {
        if (m.generator) {
          metaMap[m.method] = {
            generator: m.generator,
            note: m.note,
            generatedAt: m.generatedAt,
          };
        }
      }
      if (Object.keys(metaMap).length > 0) {
        writeStorageJson(`${FLOW_STORAGE_KEYS.step6Meta}${flowId}`, metaMap);
      }
    }

    if (ws.fishboneDiagrams.length > 0) {
      const byGroup: FishboneByGroup = {};
      for (const d of ws.fishboneDiagrams) {
        byGroup[d.groupId] = {
          groupId: d.groupId,
          categoryName: d.categoryName,
          effectText: d.effectText,
          branches: d.branches.map((b) => ({
            id: b.id,
            side: b.side === 'bottom' ? 'bottom' : 'top',
            category: b.category as FishboneByGroup[string]['branches'][number]['category'],
            label: b.label,
            causes: b.causes,
          })),
        };
      }
      writeStorageJson(`${FLOW_STORAGE_KEYS.step6Fishbone}${flowId}`, byGroup);
    }

    if (ws.fiveWhys) {
      const hasGrouped = ws.fiveWhys.steps.some((s) => Boolean(s.groupId));
      if (hasGrouped) {
        const byGroup: Record<string, { problemStatement: string; steps: { id: string; question: string; answer: string }[] }> = {};
        for (const step of ws.fiveWhys.steps) {
          const gid = step.groupId ?? 'default';
          byGroup[gid] ??= {
            problemStatement: step.problemStatement ?? ws.fiveWhys.problemStatement,
            steps: [],
          };
          byGroup[gid].steps.push({ id: step.id, question: step.question, answer: step.answer });
        }
        const first = Object.values(byGroup)[0];
        writeStorageJson(`${FLOW_STORAGE_KEYS.step6FiveWhys}${flowId}`, {
          problemStatement: first?.problemStatement ?? ws.fiveWhys.problemStatement,
          steps: first?.steps ?? [],
          byGroup,
        });
      } else {
        writeStorageJson(`${FLOW_STORAGE_KEYS.step6FiveWhys}${flowId}`, ws.fiveWhys);
      }
    }

    if (ws.fishboneDetails.length > 0) {
      writeStorageJson(`${FLOW_STORAGE_KEYS.step6FishboneDetails}${flowId}`, ws.fishboneDetails);
    }

    if (ws.fiveWhysDetails.length > 0) {
      writeStorageJson(`${FLOW_STORAGE_KEYS.step6FiveWhysDetails}${flowId}`, ws.fiveWhysDetails);
    }

    if (ws.step6FmeaRows.length > 0) {
      writeStorageJson(
        `${FLOW_STORAGE_KEYS.step6Fmea}${flowId}`,
        ws.step6FmeaRows.map((r) => ({
          ...r,
          processActivity: r.processActivity ?? '',
        })),
      );
    }

    if (Array.isArray(ws.actionProposals) && ws.actionProposals.length > 0) {
      for (const ap of ws.actionProposals) {
        writeStorageJson(`${FLOW_STORAGE_KEYS.actionProposal}${flowId}:${ap.apId}`, ap);
      }
    }
  } finally {
    hydrating = false;
  }
}

/**
 * รวบรวมข้อมูล Step 1 / 4 / 6 ปัจจุบันของ flow เพื่อส่งบันทึกลง SQL Server.
 */
export function collectFlowWorkspacePayload(
  flowId: string,
  level: CarLevel,
  projectCodes: readonly string[],
): FlowWorkspaceDto {
  const category = resolveFlowCategory({ id: flowId, level });
  const categoryType =
    category === 'product_service'
      ? 'PRODUCT_SERVICE'
      : category === 'organization'
        ? 'ORGANIZATION'
        : 'PROJECT';

  const step1 = loadStep1Metadata(flowId, level, projectCodes);
  const selectedTechniques = loadSelectedTechniques(flowId);
  const primaryTechnique = loadPrimaryTechnique(flowId);
  const paretoThreshold = loadParetoThreshold(flowId);
  const histogramSettings = loadHistogramSettings(flowId);
  const step4FmeaScores = loadFmeaScores(flowId);
  const step4PickAssignments = loadPickAssignments(flowId);

  const rawCarInfo = readStorageJson(`${FLOW_STORAGE_KEYS.step6CarInfo}${flowId}`) as CarInformationState | null;
  const carInfo = rawCarInfo
    ? {
        productProjectName: rawCarInfo.productProjectName,
        carTopic: rawCarInfo.carTopic,
        issueId: rawCarInfo.issueId,
        approvedBy: rawCarInfo.approvedBy ?? '',
        approvedDate: rawCarInfo.approvedDate ?? '',
        meetingDate: rawCarInfo.meetingDate,
        attendeesCount: parseIntOrNull(rawCarInfo.attendeesCount),
        durationMinutes: parseIntOrNull(rawCarInfo.durationMinutes),
        members: rawCarInfo.members,
      }
    : null;

  const rawMethods = (readStorageJson(`${FLOW_STORAGE_KEYS.step6Methods}${flowId}`) as string[] | null) ?? [];
  const rawMeta =
    (readStorageJson(`${FLOW_STORAGE_KEYS.step6Meta}${flowId}`) as Record<
      string,
      { generator?: string; note?: string | null; generatedAt?: string | null }
    > | null) ?? {};
  const selectedRcMethods: SelectedRcMethodDto[] = rawMethods.map((m) => ({
    method: m,
    generator: rawMeta[m]?.generator ?? null,
    note: rawMeta[m]?.note ?? null,
    generatedAt: rawMeta[m]?.generatedAt ?? null,
  }));

  const rawFishbone = readStorageJson(`${FLOW_STORAGE_KEYS.step6Fishbone}${flowId}`) as FishboneByGroup | null;
  const fishboneDiagrams = rawFishbone
    ? Object.values(rawFishbone).map((d) => ({
        groupId: d.groupId,
        categoryName: d.categoryName,
        effectText: d.effectText,
        branches: d.branches.map((b) => ({
          id: b.id,
          side: b.side,
          category: b.category,
          label: b.label,
          causes: b.causes,
        })),
      }))
    : [];

  const rawFiveWhys = readStorageJson(`${FLOW_STORAGE_KEYS.step6FiveWhys}${flowId}`) as FiveWhysState | null;
  const fiveWhys = rawFiveWhys
    ? rawFiveWhys.byGroup
      ? {
          problemStatement: rawFiveWhys.problemStatement,
          steps: Object.entries(rawFiveWhys.byGroup).flatMap(([groupId, entry]) =>
            entry.steps.map((s) => ({
              id: s.id,
              question: s.question,
              answer: s.answer,
              groupId,
              problemStatement: entry.problemStatement,
            })),
          ),
        }
      : {
          problemStatement: rawFiveWhys.problemStatement,
          steps: rawFiveWhys.steps.map((s) => ({
            id: s.id,
            question: s.question,
            answer: s.answer,
            groupId: null,
            problemStatement: rawFiveWhys.problemStatement,
          })),
        }
    : null;
  const fishboneDetails =
    (readStorageJson(`${FLOW_STORAGE_KEYS.step6FishboneDetails}${flowId}`) as CarSummaryDetailRow[] | null)?.map((r) => ({
      ...r,
      actionProposals: r.actionProposals ?? [],
    })) ?? [];
  const fiveWhysDetails =
    (readStorageJson(`${FLOW_STORAGE_KEYS.step6FiveWhysDetails}${flowId}`) as CarSummaryDetailRow[] | null)?.map((r) => ({
      ...r,
      actionProposals: r.actionProposals ?? [],
    })) ?? [];

  const step6FmeaRows =
    (readStorageJson(`${FLOW_STORAGE_KEYS.step6Fmea}${flowId}`) as FmeaTableRow[] | null)?.map((r) => ({
      id: r.id,
      groupId: r.groupId ?? null,
      processStep: r.processStep,
      processActivity: r.processActivity ?? '',
      failureMode: r.failureMode,
      effect: r.effect,
      severity: r.severity,
      cause: r.cause,
      occurrence: r.occurrence,
      detection: r.detection,
      actionProposals: r.actionProposals,
      recalcSeverity: r.recalcSeverity ?? null,
      recalcOccurrence: r.recalcOccurrence ?? null,
      recalcDetection: r.recalcDetection ?? null,
    })) ?? [];

  return {
    categoryType,
    problemType: step1.problemType,
    processCode: step1.process,
    product: (step1.product ?? '').trim() || null,
    periodFrom: step1.periodFrom || null,
    periodTo: step1.periodTo || null,
    singleProblemName: step1.singleProblemName || null,
    singleProblemCategory: step1.singleProblemCategory || null,
    singleProblemDescription: step1.singleProblemDescription || null,
    singleProblemFrequency: parseIntOrNull(step1.singleProblemFrequency),
    selectedTechniques,
    primaryTechnique,
    paretoThreshold,
    histogramBinWidth: histogramSettings.binWidth,
    histogramBinMin: histogramSettings.binMin,
    histogramBinMax: histogramSettings.binMax,
    step4FmeaScores,
    step4PickAssignments,
    carInfo,
    selectedRcMethods,
    fishboneDiagrams,
    fiveWhys,
    fishboneDetails,
    fiveWhysDetails,
    step6FmeaRows,
    actionProposals: [],
  };
}

/**
 * บันทึก workspace ลง SQL Server ทันที.
 */
export async function flushWorkspaceSync(
  flowId: string,
  level: CarLevel,
  projectCodes: readonly string[],
): Promise<void> {
  const existingTimer = pendingTimers.get(flowId);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    pendingTimers.delete(flowId);
  }
  const payload = collectFlowWorkspacePayload(flowId, level, projectCodes);
  emitAutoSaveStatus({ status: 'saving', lastSavedAt: null, error: null });
  try {
    await saveFlowWorkspace(flowId, payload);
    const savedAt = new Date().toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    emitAutoSaveStatus({ status: 'saved', lastSavedAt: savedAt, error: null });
  } catch (reason) {
    emitAutoSaveStatus({
      status: 'error',
      lastSavedAt: null,
      error: errorMessage(reason),
      retry: () => {
        void flushWorkspaceSync(flowId, level, projectCodes);
      },
    });
  }
}

/**
 * แจ้งว่าข้อมูลของ flowId มีการเปลี่ยนแปลง — จะ debounce ส่งลง SQL Server เฉพาะเมื่อ flowId ถูกลงทะเบียนใช้งานจริง.
 */
export function notifyWorkspaceChanged(flowId: string): void {
  if (hydrating) return;
  const ctx = activeContexts.get(flowId);
  if (!ctx) return;

  const existingTimer = pendingTimers.get(flowId);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  const timer = window.setTimeout(() => {
    pendingTimers.delete(flowId);
    void flushWorkspaceSync(flowId, ctx.level, ctx.projectCodes);
  }, 550);
  pendingTimers.set(flowId, timer);
}

subscribeWorkspaceChanged(notifyWorkspaceChanged);
