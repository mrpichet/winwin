import { request } from './client';
import type { ActionProposalStatus } from '../features/flow/ActionProposalDetailPage';

export interface WorkspaceSummaryDto {
  flowId: string;
  categoryType: string | null;
  problemType: string | null;
  processCode: string | null;
  product: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  singleProblemCategory: string | null;
  carMeetingDate: string | null;
}

export interface Step4FmeaScoreDto {
  severity: number | null;
  occurrence: number | null;
  detection: number | null;
  processActivity?: string | null;
}

export interface TeamMemberDto {
  id: string;
  name: string;
  role: string;
}

export interface CarInformationDto {
  productProjectName: string;
  carTopic: string;
  issueId: string;
  approvedBy?: string;
  approvedDate?: string;
  meetingDate: string;
  attendeesCount: number | null;
  durationMinutes: number | null;
  members: TeamMemberDto[];
}

export interface SelectedRcMethodDto {
  method: string;
  generator: string | null;
  note: string | null;
  generatedAt: string | null;
}

export interface FishboneCauseDto {
  id: string;
  text: string;
  highlighted: boolean;
}

export interface FishboneBranchDto {
  id: string;
  side: string;
  category: string;
  label: string;
  causes: FishboneCauseDto[];
}

export interface FishboneDiagramDto {
  groupId: string;
  categoryName: string;
  effectText: string;
  branches: FishboneBranchDto[];
}

export interface FiveWhysStepDto {
  id: string;
  question: string;
  answer: string;
  groupId?: string | null;
  problemStatement?: string | null;
}

export interface FiveWhysDto {
  problemStatement: string;
  steps: FiveWhysStepDto[];
}

export interface SummaryDetailRowDto {
  id: string;
  topic: string;
  category: string;
  rootCause: string;
  solution: string;
  actionLevel: string;
  actionProposals: string[];
  actionStatus: string;
  actionDate: string;
  owner: string;
}

export interface Step6FmeaRowDto {
  id: string;
  groupId: string | null;
  processStep: string;
  processActivity?: string | null;
  failureMode: string;
  effect: string;
  severity: number;
  cause: string;
  occurrence: number;
  detection: number;
  actionProposals: string[];
  recalcSeverity: number | null;
  recalcOccurrence: number | null;
  recalcDetection: number | null;
}

export interface ActionProposalDto {
  apId: string;
  actionProposalName: string;
  originator: string;
  problem: string;
  problemDescription: string;
  rootCause: string;
  rootCauseCategory: string;
  phaseOriginated: string;
  phaseFound: string;
  implementationStrategy: string;
  stepOfActionProposal: string;
  status: ActionProposalStatus;
}

export interface FlowWorkspaceDto {
  categoryType: string | null;
  problemType: string | null;
  processCode: string | null;
  product: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  singleProblemName: string | null;
  singleProblemCategory: string | null;
  singleProblemDescription: string | null;
  singleProblemFrequency: number | null;
  selectedTechniques: string[];
  primaryTechnique: string | null;
  paretoThreshold?: number | null;
  histogramBinWidth?: number | null;
  histogramBinMin?: number | null;
  histogramBinMax?: number | null;
  step4FmeaScores: Record<string, Step4FmeaScoreDto>;
  step4PickAssignments: Record<string, string>;
  carInfo: CarInformationDto | null;
  selectedRcMethods: SelectedRcMethodDto[];
  fishboneDiagrams: FishboneDiagramDto[];
  fiveWhys: FiveWhysDto | null;
  fishboneDetails: SummaryDetailRowDto[];
  fiveWhysDetails: SummaryDetailRowDto[];
  step6FmeaRows: Step6FmeaRowDto[];
  actionProposals: ActionProposalDto[];
}

export function getWorkspaceSummaries(signal?: AbortSignal): Promise<Record<string, WorkspaceSummaryDto>> {
  return request<Record<string, WorkspaceSummaryDto>>('/flows/workspace-summaries', signal ? { signal } : {});
}

export function getFlowWorkspace(flowId: string, signal?: AbortSignal): Promise<FlowWorkspaceDto> {
  return request<FlowWorkspaceDto>(`/flows/${encodeURIComponent(flowId)}/workspace`, signal ? { signal } : {});
}

export function saveFlowWorkspace(flowId: string, body: FlowWorkspaceDto): Promise<FlowWorkspaceDto> {
  return request<FlowWorkspaceDto>(`/flows/${encodeURIComponent(flowId)}/workspace`, {
    method: 'PUT',
    body,
  });
}

export function getActionProposalApi(
  flowId: string,
  apId: string,
  signal?: AbortSignal,
): Promise<ActionProposalDto> {
  return request<ActionProposalDto>(`/flows/${encodeURIComponent(flowId)}/action-proposals`, {
    query: { apId },
    ...(signal ? { signal } : {}),
  });
}

export function saveActionProposalApi(
  flowId: string,
  apId: string,
  body: ActionProposalDto,
): Promise<ActionProposalDto> {
  return request<ActionProposalDto>(`/flows/${encodeURIComponent(flowId)}/action-proposals`, {
    method: 'PUT',
    query: { apId },
    body,
  });
}
