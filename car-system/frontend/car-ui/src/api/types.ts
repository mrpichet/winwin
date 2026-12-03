/**
 * ชนิดข้อมูลของ REST API (ตรงกับ docs/api.md และ DTO ของ backend (car.api.dto)).
 * วันที่เป็นสตริง `YYYY-MM-DD` และวันเวลาเป็น ISO-8601 พร้อม offset
 */

export type CarStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'TRIAGED'
  | 'ANALYZING'
  | 'CAUSE_CONFIRMED'
  | 'ACTION_PLANNED'
  | 'ACTION_APPROVED'
  | 'IN_PROGRESS'
  | 'EFFECTIVENESS_CHECK'
  | 'CLOSED'
  | 'REJECTED'
  | 'ON_HOLD';

export type CarLevel = 'ORGANIZATION' | 'PROJECT';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type Role = 'REPORTER' | 'ANALYST' | 'REVIEWER' | 'ACTION_OWNER' | 'ADMIN' | 'EPG' | 'PM';
export type SelectionStatus = 'PENDING' | 'APPROVED' | 'CHANGED_AFTER_APPROVAL';
export type CauseStatus = 'HYPOTHESIS' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
export type ActionStatus = 'PLANNED' | 'IN_PROGRESS' | 'DONE' | 'VERIFIED_PASS' | 'VERIFIED_FAIL' | 'REPLANNED';
export type Verdict = 'PENDING' | 'PASS' | 'FAIL';
export type Channel = 'UI' | 'API' | 'MCP' | 'SYSTEM';
export type CostType = 'PROBLEM' | 'ACTION';
export type YearFormat = 'BE' | 'CE';
export type KpiComparator = 'LTE' | 'GTE' | 'LT' | 'GT';
export type AnalysisKind = 'PARETO' | 'FMEA' | 'FISHBONE' | 'FIVE_WHYS' | 'ODC' | 'BOTTLENECK' | 'STATISTICS' | 'EXTERNAL';
export type TransitionKind = 'FORWARD' | 'REJECT' | 'HOLD' | 'RESUME' | 'REOPEN' | 'REANALYZE' | 'REPLAN';
export type AlertLevel = 'DUE_SOON' | 'OVERDUE' | 'PAUSED';
export type StatTestKind = 'DESCRIPTIVE' | 'TWO_SAMPLE_T' | 'PAIRED_T' | 'CORRELATION';
export type ApprovalType = 'PROBLEM_SELECTION' | 'CAUSE_CONFIRMATION' | 'ACTION_PLAN' | 'EFFECTIVENESS' | 'REJECT' | 'REOPEN';
export type Decision = 'APPROVE' | 'RETURN' | 'PASS' | 'FAIL';

export interface User {
  id: string;
  name: string;
  email: string;
  roles: Role[];
  team: string | null;
  active: boolean;
  reviewer?: boolean;
}

export interface Project {
  code: string;
  name: string;
  active: boolean;
}

export interface OrganizationalFocus {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
}

export interface Evidence {
  id: string;
  title: string;
  url: string | null;
  description: string | null;
  methodId: string | null;
  addedBy: string;
  addedAt: string;
}

export interface EvidenceInput {
  title: string;
  url: string;
  description?: string;
  methodId?: string | null;
}

export interface ProblemCollection {
  periodLabel: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dataType: string | null;
  organizationalFocusId: string | null;
  remark: string | null;
  description: string | null;
  baselineRef: string | null;
}

export interface ProblemCandidate {
  id: string;
  no: number;
  category: string;
  description: string | null;
  frequency: number;
  weight: number;
  source: string | null;
}

export interface ProblemSelection {
  id: string;
  revision: number;
  selectedCandidateIds: string[];
  approverRole: Role | null;
  approvedBy: string | null;
  approvedDate: string | null;
  decisionSummary: string | null;
  rationale: string | null;
  status: SelectionStatus;
  updatedAt: string | null;
  updatedBy: string | null;
  approvedAt: string | null;
  warnings: string[];
  changeNote: string | null;
}

export interface Metric {
  id: string;
  name: string;
  definition: string | null;
  unit: string | null;
  baseline: number | null;
  target: number | null;
  usl: number | null;
  lsl: number | null;
  ppbRef: string | null;
  adjustmentNote: string | null;
  dataSource: string | null;
}

export interface PriorityScore {
  impact: number;
  frequency: number;
  risk: number;
  rationale: string | null;
}

export interface HoldInfo {
  reason: string;
  expectedReviewDate: string;
  since: string;
  heldBy: string;
}

export interface StatusChange {
  from: CarStatus | null;
  to: CarStatus;
  at: string;
  actorId: string;
  reason: string | null;
  roundNo: number;
}

export interface RecurrenceCheck {
  id: string;
  checkDate: string;
  recurred: boolean;
  note: string | null;
  evidenceUrl: string | null;
  recordedBy: string;
  recordedAt: string;
}

export interface ReopenRecord {
  at: string;
  actorId: string;
  reason: string;
  evidence: Evidence[];
  newRound: number;
}

export interface CostItem {
  id: string;
  type: CostType;
  label: string;
  quantity: number;
  unitCost: number;
  actionId: string | null;
}

export interface KpiCriteria {
  metricName: string | null;
  definition: string | null;
  dataSource: string | null;
  baseline: number | null;
  target: number | null;
  comparator: KpiComparator | null;
  minSampleSize: number | null;
}

export interface EffectivenessCheck {
  id: string;
  measuredValue: number;
  sampleSize: number;
  dataSource: string | null;
  sameDefinition: boolean;
  comment: string | null;
  evidence: Evidence[];
  recordedBy: string;
  recordedAt: string;
  meetsCriteria: boolean;
  verdict: Verdict;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  warnings: string[];
}

export interface Cause {
  id: string;
  description: string;
  category: string | null;
  analystId: string | null;
  methodIds: string[];
  evidence: Evidence[];
  analysisIds: string[];
  confidence: number | null;
  confidenceRationale: string | null;
  status: CauseStatus;
  requestedAt: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  reviewComment: string | null;
  approvalWarnings: string[];
}

export interface CorrectiveAction {
  id: string;
  causeId: string | null;
  title: string;
  description: string | null;
  ownerId: string | null;
  dueDate: string | null;
  status: ActionStatus;
  kpi: KpiCriteria | null;
  standardize: boolean;
  createdAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  checks: EffectivenessCheck[];
}

/* ---------- ข้อมูลการวิเคราะห์ (ตรงกับ sealed interface AnalysisData) ---------- */

export interface ParetoInput {
  id: string;
  no: number;
  category: string;
  frequency: number;
  weight: number;
}
export interface FmeaItem {
  id: string;
  failureMode: string;
  effect: string;
  cause: string;
  severity: number;
  severityRationale: string;
  occurrence: number;
  occurrenceRationale: string;
  detection: number;
  detectionRationale: string;
}
export interface FishboneCategory {
  name: string;
  causes: string[];
}
export interface OdcRecord {
  defectRef: string;
  defectType: string;
  trigger: string;
  activity: string;
  impact: string;
}
export interface BottleneckStep {
  name: string;
  avgProcessMinutes: number;
  avgWaitMinutes: number;
  queueLength: number;
}

export type AnalysisData =
  | { type: 'PARETO'; items: ParetoInput[] }
  | { type: 'FMEA'; items: FmeaItem[] }
  | { type: 'FISHBONE'; problem: string; categories: FishboneCategory[] }
  | { type: 'FIVE_WHYS'; problem: string; whys: string[]; rootCause: string }
  | { type: 'ODC'; records: OdcRecord[] }
  | { type: 'BOTTLENECK'; steps: BottleneckStep[] }
  | {
      type: 'STATISTICS';
      kind: StatTestKind;
      metricDefinition: string;
      dataSource: string;
      beforeLabel: string;
      afterLabel: string;
      before: number[];
      after: number[];
      confidenceLevel: number;
      sameDefinitionConfirmed: boolean;
    }
  | {
      type: 'EXTERNAL';
      methodName: string;
      tool: string;
      sampleSize: number | null;
      period: string;
      hypothesis: string;
      resultSummary: string;
      pValue: number | null;
      ciLow: number | null;
      ciHigh: number | null;
      correlational: boolean;
      evidenceUrl: string;
    };

export interface AnalysisArtifact {
  id: string;
  kind: AnalysisKind;
  methodId: string | null;
  title: string;
  causeIds: string[];
  createdBy: string;
  createdAt: string;
  data: AnalysisData;
}

export interface ParetoRow {
  rank: number;
  id: string;
  no: number;
  category: string;
  frequency: number;
  weight: number;
  score: number;
  cumulative: number;
  cumulativePercent: number | null;
}

export interface ParetoResult {
  rows: ParetoRow[];
  total: number;
  message: string | null;
}

export interface FmeaRow {
  item: FmeaItem;
  rpn: number;
  highRpn: boolean;
  highSeverity: boolean;
  highSeverityLowRpn: boolean;
  missingRationale: boolean;
}

export interface FmeaResult {
  rows: FmeaRow[];
  highSeverityLevel: number;
  rpnThreshold: number;
}

export interface Descriptive {
  n: number;
  mean: number;
  sd: number;
  ciLow: number;
  ciHigh: number;
  confidenceLevel: number;
  min: number;
  max: number;
}

export interface TTestResult {
  paired: boolean;
  before: Descriptive;
  after: Descriptive;
  meanDifference: number;
  ciLow: number;
  ciHigh: number;
  tStatistic: number;
  degreesOfFreedom: number;
  pValue: number;
  confidenceLevel: number;
}

export interface CorrelationResult {
  n: number;
  r: number;
  pValue: number;
  slope: number;
  intercept: number;
  rSquare: number;
}

export interface StatisticsOutcome {
  kind: StatTestKind;
  before: Descriptive | null;
  after: Descriptive | null;
  tTest: TTestResult | null;
  correlation: CorrelationResult | null;
}

export interface AnalysisView {
  artifact: AnalysisArtifact;
  result: unknown;
  warnings: string[];
}

export interface RoundDto {
  number: number;
  openedAt: string | null;
  openReason: string | null;
  problemCandidates: ProblemCandidate[];
  selectionHistory: ProblemSelection[];
  causes: Cause[];
  analyses: AnalysisArtifact[];
  actions: CorrectiveAction[];
  closed: boolean;
  closeReason: string | null;
}

export interface Car {
  id: string;
  carCode: string;
  carName: string;
  carLevel: CarLevel | null;
  projectCode: string | null;
  projectName: string | null;
  carOwnerId: string | null;
  reporterId: string | null;
  team: string | null;
  process: string | null;
  priority: Priority;
  priorityScore: PriorityScore | null;
  status: CarStatus;
  previousStatus: CarStatus | null;
  hold: HoldInfo | null;
  recurring: boolean;
  relatedCarIds: string[];
  createdAt: string;
  updatedAt: string | null;
  submittedAt: string | null;
  closedAt: string | null;
  followUpDays: number;
  rejectReason: string | null;
  version: number;
  problemCollection: ProblemCollection;
  metrics: Metric[];
  evidence: Evidence[];
  currentRound: number;
  rounds: RoundDto[];
  recurrenceChecks: RecurrenceCheck[];
  statusHistory: StatusChange[];
  reopenHistory: ReopenRecord[];
  lessonsLearned: string | null;
  costItems: CostItem[];
}

export interface RuleResult {
  allowed: boolean;
  blockers: string[];
  warnings: string[];
}

export interface TransitionOption {
  target: CarStatus;
  label: string;
  kind: TransitionKind;
  allowed: boolean;
  blockers: string[];
  warnings: string[];
  requiresReason: boolean;
  requiresReviewDate: boolean;
  requiresEvidence: boolean;
  consequence: string | null;
}

export interface ActionAlert {
  carId: string;
  carCode: string;
  carName: string;
  actionId: string;
  actionTitle: string;
  ownerId: string | null;
  ownerName: string | null;
  dueDate: string;
  daysLeft: number;
  level: AlertLevel;
  priority: Priority;
  message: string;
}

export interface CostSummary {
  copq: number;
  actionCost: number;
  netBenefit: number;
  benefitRatio: number | null;
}

export interface CarDetail {
  car: Car;
  pareto: ParetoResult;
  analyses: Record<string, AnalysisView[]>;
  transitions: TransitionOption[];
  alerts: ActionAlert[];
  cost: CostSummary;
  selectionWarnings: string[];
  draftSummary: string | null;
  causeChecks: Record<string, RuleResult>;
  candidatesEditable: RuleResult;
  withinFollowUp: boolean;
  followUpEnd: string | null;
  warnings: string[];
}

export interface CarListItem {
  id: string;
  carCode: string;
  carName: string;
  carLevel: CarLevel | null;
  projectCode: string | null;
  projectName: string | null;
  focusId: string | null;
  focusName: string | null;
  ownerId: string | null;
  ownerName: string | null;
  team: string | null;
  process: string | null;
  priority: Priority;
  priorityScore: number | null;
  status: CarStatus;
  previousStatus: CarStatus | null;
  recurring: boolean;
  openActions: number;
  overdueActions: number;
  nextDueDate: string | null;
  roundNo: number;
  createdAt: string;
  updatedAt: string | null;
  version: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface DuplicateCandidate {
  carId: string;
  carCode: string;
  carName: string;
  status: CarStatus;
  similarity: number;
}

export interface MyActionItem {
  carId: string;
  carCode: string;
  carName: string;
  carStatus: CarStatus;
  carVersion: number;
  actionId: string;
  title: string;
  status: ActionStatus;
  dueDate: string | null;
  daysLeft: number;
  alert: AlertLevel | null;
  kpiMetric: string | null;
  latestVerdict: Verdict | null;
}

export interface ApprovalItem {
  type: ApprovalType;
  carId: string;
  carCode: string;
  carName: string;
  carStatus: CarStatus;
  carVersion: number;
  targetId: string | null;
  title: string;
  detail: string | null;
  since: string | null;
  requiredRole: string | null;
  check: RuleResult;
}

export interface Bucket {
  key: string;
  label: string;
  value: number;
}

export interface BeforeAfter {
  carId: string;
  carCode: string;
  actionTitle: string;
  metricName: string | null;
  baseline: number | null;
  target: number | null;
  measured: number | null;
  comparator: KpiComparator | null;
  verdict: Verdict | null;
}

export interface CostBar {
  carId: string;
  carCode: string;
  copq: number;
  actionCost: number;
}

export interface OnHoldItem {
  carId: string;
  carCode: string;
  carName: string;
  previousStatus: CarStatus | null;
  since: string | null;
  days: number;
  reason: string | null;
  expectedReviewDate: string | null;
  reviewOverdue: boolean;
  longHold: boolean;
}

export interface DashboardCards {
  openCars: number;
  overdueCars: number;
  overdueActions: number;
  pendingActions: number;
  longOnHold: number;
  causeEvidencePercent: number | null;
  causeConfirmed: number;
  causeTotal: number;
  effectivenessPassPercent: number | null;
  effectivenessPassed: number;
  effectivenessChecked: number;
}

export interface Dashboard {
  cards: DashboardCards;
  byStatus: Bucket[];
  byPriority: Bucket[];
  byTeam: Bucket[];
  byProcess: Bucket[];
  recurringProblems: Bucket[];
  recurringCauses: Bucket[];
  beforeAfter: BeforeAfter[];
  costs: CostBar[];
  onHold: OnHoldItem[];
  alerts: ActionAlert[];
}

export interface LessonItem {
  carId: string;
  carCode: string;
  carName: string;
  closedAt: string | null;
  team: string | null;
  process: string | null;
  focusName: string | null;
  lessons: string | null;
  causes: string[];
  actions: string[];
}

export interface CostView {
  carId: string;
  carCode: string;
  carName: string;
  status: CarStatus;
  summary: CostSummary;
  items: CostItem[];
  formula: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string | null;
  actorName: string | null;
  channel: Channel;
  onBehalfOf: string | null;
  carId: string | null;
  carCode: string | null;
  action: string;
  detail: string | null;
}

export interface ApprovalRecord {
  at: string | null;
  type: string;
  by: string | null;
  byName: string | null;
  round: number;
  decision: string;
  detail: string | null;
  warnings: string[];
}

export interface WorkflowEvidence {
  car: Car;
  approvals: ApprovalRecord[];
  methodsUsed: string[];
  audit: AuditEntry[];
  userNames: Record<string, string>;
}

export interface AnalysisMethod {
  id: string;
  name: string;
  stages: string[];
  suitableFor: string | null;
  limitations: string | null;
  resultType: string | null;
  brainstorming: boolean;
  toolLevel: string;
  kind: AnalysisKind | null;
  active: boolean;
}

export interface ScoreLevel {
  level: number;
  label: string;
  description: string | null;
}

export interface MetricTemplate {
  id: string;
  name: string;
  definition: string | null;
  unit: string | null;
  comparator: KpiComparator | null;
}

export interface OdcOptions {
  defectTypes: string[];
  triggers: string[];
  activities: string[];
  impacts: string[];
}

export interface Settings {
  version: number;
  users: User[];
  teams: string[];
  processes: string[];
  scoreLevels: ScoreLevel[];
  metricTemplates: MetricTemplate[];
  analysisMethods: AnalysisMethod[];
  odcOptions: OdcOptions | null;
  projects: Project[];
  organizationalFocus: OrganizationalFocus[];
  dataTypes: string[];
  alertDaysDefault: number;
  alertDaysByPriority: Partial<Record<Priority, number>>;
  followUpDaysDefault: number;
  longHoldDays: number;
  yearFormat: YearFormat;
  carCodePattern: string;
  fmeaHighSeverity: number;
  fmeaRpnThreshold: number;
  minSampleSizeWarning: number;
}

export interface SessionInfo {
  actor: User | null;
  users: User[];
  yearFormat: YearFormat;
  timezone: string;
  serverTime: string;
}

export interface SelectionView {
  carVersion: number;
  latest: ProblemSelection | null;
  history: ProblemSelection[];
  warnings: string[];
  draftSummary: string | null;
  candidatesEditable: RuleResult;
}

export interface FieldErrorItem {
  field: string;
  message: string;
}
