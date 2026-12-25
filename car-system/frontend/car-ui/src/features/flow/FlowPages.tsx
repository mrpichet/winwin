import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { deleteFlow, getFlow, listFlows } from '../../api/flowApi';
import { getFlowWorkspace, getWorkspaceSummaries, type WorkspaceSummaryDto } from '../../api/flowWorkspaceApi';
import { errorMessage } from '../../api/errors';
import { FLOW_STEPS, formatCarCode, toUiCompletedStep, type FlowDetail, type FlowListItem } from '../../api/flowTypes';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { SINGLE_PROBLEM_PHASES, WORKFLOW_PHASES, WorkflowStepper } from '../../components/WorkflowStepper';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { useAsync, useErrorText } from '../../lib/hooks';
import { LEVEL_LABEL } from '../../lib/labels';
import {
  formatSelectedTechniques,
  loadSelectedTechniques,
  type AnalysisTechnique,
} from './analysisTechniques';
import { AutoSaveIndicator } from './components/AutoSaveIndicator';
import { FlowDatabaseTable } from './components/FlowDatabaseTable';
import { resetAutoSaveStatus } from './useAutoSave';
import {
  filterFlowsByCategory,
  FLOW_CATEGORIES,
  markProductServiceFlow,
  parseFlowCategory,
  resolveFlowCategory,
  unmarkProductServiceFlow,
  type FlowCategory,
} from './flowCategories';
import {
  loadStep1Metadata,
  PROBLEM_TYPE_LABEL,
  type Step1Metadata,
} from './step1Metadata';
import type { StepProps } from './stepKit';
import { Step1Scope } from './steps/Step1Scope';
import { Step2Problems } from './steps/Step2Problems';
import { Step3Grouping } from './steps/Step3Grouping';
import { Step4Calculation } from './steps/Step4Calculation';
import { Step5Selection } from './steps/Step5Selection';
import { Step6RootCause } from './steps/Step6RootCause';
import { Step8Actions } from './steps/Step8Actions';
import { Step9Effectiveness } from './steps/Step9Effectiveness';
import { loadPrimaryTechnique } from './steps/step4/step4Storage';
import {
  flushWorkspaceSync,
  hydrateFlowWorkspace,
  hydrateWorkspaceSummaries,
  registerActiveFlowWorkspace,
  unregisterActiveFlowWorkspace,
} from './flowWorkspaceSync';

/**
 * หน้าแสดงรายการ CAR Flow แยกตาม Database (Organization / Project / Product & Service).
 * @param props หมวดหมู่ของ Database
 * @returns JSX
 */
export function FlowDatabasePage({ category }: { category: FlowCategory }) {
  const meta = FLOW_CATEGORIES[category];
  const { actor } = useSession();
  const state = useAsync(async (s) => {
    const [flows, summaries] = await Promise.all([
      listFlows(s),
      getWorkspaceSummaries(s).catch((): Record<string, WorkspaceSummaryDto> => ({})),
    ]);
    hydrateWorkspaceSummaries(summaries, flows);
    return flows.map((f) => ({
      ...f,
      product: summaries[f.id]?.product ?? f.product ?? null,
    }));
  }, [actor?.id]);
  const error = useErrorText(state.error);
  const toast = useToast();
  const [deleting, setDeleting] = useState<FlowListItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const items = state.data ? filterFlowsByCategory(state.data, category) : [];
  const createUrl = `/flows/new?category=${encodeURIComponent(category)}`;

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteFlow(deleting.id, deleting.version);
      unmarkProductServiceFlow(deleting.id);
      toast.show(`ลบ ${formatCarCode(deleting.code)} แล้ว`);
      setDeleting(null);
      state.reload();
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="page" data-testid={`flow-db-${category}`}>
      <div className="page-head">
        <h1>{meta.title}</h1>
        <Link to={createUrl} className="btn btn-primary" data-testid="new-flow">
          + เพิ่ม CAR
        </Link>
      </div>
      {state.loading && !state.data && <Skeleton rows={4} />}
      {error && <ErrorState message={error} onRetry={state.reload} />}
      {state.data && items.length === 0 && (
        <EmptyState title={meta.emptyTitle}>
          <p className="muted">{meta.emptyHint}</p>
          <Link to={createUrl} className="btn btn-primary" data-testid="empty-new-flow">
            + เพิ่ม CAR
          </Link>
        </EmptyState>
      )}
      {state.data && items.length > 0 && (
        <FlowDatabaseTable
          items={items}
          category={category}
          caption={`รายการ ${meta.title}`}
          onRequestDelete={setDeleting}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={`ยืนยันลบ ${deleting ? formatCarCode(deleting.code) : ''}`}
        tone="danger"
        confirmText="ลบ CAR Flow"
        busy={deleteBusy}
        onCancel={() => { setDeleting(null); }}
        onConfirm={() => { void confirmDelete(); }}
      >
        <p>ข้อมูลและขั้นตอนทั้งหมดของ CAR Flow นี้จะถูกลบ และไม่สามารถกู้คืนจากหน้าจอได้</p>
      </ConfirmDialog>
    </div>
  );
}

/**
 * หน้าสร้าง CAR Flow (ขั้นที่ 1) — รับค่า category จาก URL เพื่อตั้งค่าเริ่มต้น แล้วสร้างเสร็จไปขั้นที่ 2.
 * @returns JSX
 */
export function NewFlowPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const category = parseFlowCategory(params.get('category'));
  const meta = FLOW_CATEGORIES[category];

  return (
    <div className="page">
      <nav className="breadcrumb" aria-label="เส้นทาง">
        <Link to={meta.route}>{meta.title}</Link> / เพิ่ม CAR
      </nav>
      <h1>เพิ่ม CAR · {meta.title}</h1>
      <WorkflowStepper steps={FLOW_STEPS} current={1} completed={0} onSelect={() => undefined} />
      <Step1Scope
        key={category}
        flow={null}
        initialCategory={category}
        canCreateOrganization={true}
        onSaved={(f) => {
          if (category === 'product_service') {
            markProductServiceFlow(f.id);
          }
          void flushWorkspaceSync(f.id, f.level, f.scope.projectCodes);
          if (f.completedStep >= 5) {
            toast.show(`สร้าง ${formatCarCode(f.code)} แล้ว — พร้อมวิเคราะห์สาเหตุราก`);
            void navigate(`/flows/${encodeURIComponent(f.id)}?step=6`);
          } else {
            toast.show(`สร้าง ${formatCarCode(f.code)} แล้ว — ระบบดึงปัญหาในขอบเขต ${String(f.problems.length)} รายการ`);
            void navigate(`/flows/${encodeURIComponent(f.id)}?step=2`);
          }
        }}
      />
    </div>
  );
}

/**
 * หน้า CAR Flow: Stepper + ฟอร์มของขั้นที่เลือก (ไปได้เฉพาะขั้นที่ผ่านแล้วและขั้นถัดไป).
 * @returns JSX
 */
export function FlowDetailPage() {
  // Step 1: โหลด flow และขั้นจาก URL
  const { id = '' } = useParams();
  const { actor } = useSession();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const state = useAsync(async (s) => {
    const [detail, workspace] = await Promise.all([
      getFlow(id, s),
      getFlowWorkspace(id, s).catch(() => null),
    ]);
    if (workspace) {
      hydrateFlowWorkspace(detail.id, detail.level, detail.scope.projectCodes, workspace);
    }
    return detail;
  }, [id, actor?.id]);
  const error = useErrorText(state.error);
  const flow = state.data;
  useEffect(() => {
    if (!flow) return;
    registerActiveFlowWorkspace(flow.id, flow.level, flow.scope.projectCodes);
    return () => {
      unregisterActiveFlowWorkspace(flow.id);
    };
  }, [flow]);
  const [reloadNonce, setReloadNonce] = useState(0);
  useEffect(() => {
    resetAutoSaveStatus();
  }, [id]);
  // รีเฟรชข้อมูลอัตโนมัติเมื่อผู้ใช้สลับกลับมาจาก Excel Add-in และพบว่าเวอร์ชันฝั่ง server อัปเดตแล้ว
  const { setData } = state;
  useEffect(() => {
    if (!flow) return;
    let active = true;
    const syncIfServerUpdated = () => {
      if (document.visibilityState === 'hidden') return;
      void getFlow(flow.id)
        .then((latest) => {
          if (active && latest.version !== flow.version) {
            setData(latest);
            setReloadNonce((n) => n + 1);
          }
        })
        .catch(() => {
          // Ignore transient network errors on background focus sync
        });
    };
    window.addEventListener('focus', syncIfServerUpdated);
    document.addEventListener('visibilitychange', syncIfServerUpdated);
    return () => {
      active = false;
      window.removeEventListener('focus', syncIfServerUpdated);
      document.removeEventListener('visibilitychange', syncIfServerUpdated);
    };
  }, [flow, setData]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [selectedTechniquesByFlow, setSelectedTechniquesByFlow] = useState<Record<string, AnalysisTechnique[]>>({});
  const [primaryTechByFlow, setPrimaryTechByFlow] = useState<Record<string, AnalysisTechnique | null>>({});
  const [step1MetaByFlow, setStep1MetaByFlow] = useState<Record<string, Step1Metadata>>({});
  const selectedTechniques = flow
    ? (selectedTechniquesByFlow[flow.id] ?? loadSelectedTechniques(flow.id))
    : [];
  const primaryTechnique = flow
    ? (primaryTechByFlow[flow.id] !== undefined ? primaryTechByFlow[flow.id] : loadPrimaryTechnique(flow.id))
    : null;
  const step1Meta = flow
    ? (step1MetaByFlow[flow.id] ?? loadStep1Metadata(flow.id, flow.level, flow.scope.projectCodes))
    : null;
  const uiCompleted = flow ? toUiCompletedStep(flow.completedStep) : 0;
  const requested = Number(params.get('step'));
  const maxStep = flow ? Math.min(8, uiCompleted + 1) : 1;
  const step = flow ? (requested >= 1 && requested <= maxStep ? requested : maxStep) : 1;
  // Step 2: ย้ายโฟกัสไปหัวข้อเมื่อเปลี่ยนขั้น (ผู้ใช้แป้นพิมพ์/โปรแกรมอ่านหน้าจอรู้ว่าเนื้อหาเปลี่ยน)
  const shownStep = flow ? step : 0;
  const lastStep = useRef(0);
  useEffect(() => {
    // ไม่ย้ายโฟกัสตอนเปิดหน้าครั้งแรก (ยังไม่มีขั้นก่อนหน้า)
    if (shownStep === 0) return;
    if (lastStep.current !== 0 && lastStep.current !== shownStep) headingRef.current?.focus();
    lastStep.current = shownStep;
  }, [shownStep]);
  const go = (n: number) => {
    setParams({ step: String(n) });
  };
  const exportWorkbook = async () => {
    if (!flow || exportBusy) return;
    setExportBusy(true);
    try {
      const { downloadFlowWorkbook } = await import('./flowExcel');
      downloadFlowWorkbook(flow);
    } catch (reason) {
      toast.show(`ส่งออก Excel ไม่สำเร็จ: ${errorMessage(reason)}`, 'error');
    } finally {
      setExportBusy(false);
    }
  };
  // Step 3: สถานะโหลด
  if (state.loading && !flow) return <Skeleton rows={8} />;
  if (error && !flow) return <ErrorState message={error} onRetry={state.reload} />;
  if (!flow) return <EmptyState title="ไม่พบ CAR Flow" />;

  const flowCategory = resolveFlowCategory(flow);
  const categoryMeta = FLOW_CATEGORIES[flowCategory];
  const isSingleProblem = flow.level === 'PROJECT' && step1Meta?.problemType === 'SINGLE_PROBLEM';
  const singleDone = uiCompleted >= 8 ? 4 : uiCompleted >= 7 ? 3 : uiCompleted >= 6 ? 2 : uiCompleted >= 1 ? 1 : 0;

  const shouldSkipStep5 = () => {
    const latestPrimary = loadPrimaryTechnique(flow.id);
    return !latestPrimary || latestPrimary === 'FMEA';
  };

  const resolveNextStep = (currentStep: number): number => {
    if (isSingleProblem && currentStep === 1) return 6;
    if (currentStep === 4 && shouldSkipStep5()) return 6;
    return Math.min(8, currentStep + 1);
  };

  const resolveBackStep = (currentStep: number): number => {
    if (isSingleProblem && currentStep === 6) return 1;
    if (currentStep === 6 && shouldSkipStep5()) return 4;
    return Math.max(1, currentStep - 1);
  };

  // Step 4: props ของขั้น
  const props: StepProps = {
    flow,
    onSaved: (f: FlowDetail, next: boolean) => {
      state.setData(f);
      void flushWorkspaceSync(f.id, f.level, f.scope.projectCodes);
      toast.show('บันทึกแล้ว');
      if (next) {
        go(resolveNextStep(step));
      }
    },
    onAutoSaved: (f: FlowDetail) => {
      state.setData(f);
    },
    onNext: () => {
      go(resolveNextStep(step));
    },
    onBack: () => {
      go(resolveBackStep(step));
    },
  };
  const key = `${flow.id}-${String(step)}-${String(reloadNonce)}`;
  const displayCode = formatCarCode(flow.code);
  // Step 5: render
  return (
    <div className="page">
      <nav className="breadcrumb" aria-label="เส้นทาง">
        <Link to={categoryMeta.route}>{categoryMeta.title}</Link> / {displayCode}
      </nav>
      <div className="page-head">
        <h1 ref={headingRef} tabIndex={-1} data-testid="flow-heading">
          {displayCode} · {flow.title}
        </h1>
        <div className="button-row">
          <AutoSaveIndicator />
          <button type="button" className="btn" disabled={exportBusy} onClick={() => { void exportWorkbook(); }}>
            {exportBusy ? 'กำลังส่งออก…' : 'Export Excel'}
          </button>
        </div>
      </div>
      <p className="muted" data-testid="flow-meta">
        {flowCategory === 'product_service' ? 'หมวด Product & Service' : LEVEL_LABEL[flow.level]} ·{' '}
        {flow.scope.mode === 'DATE_RANGE' ? `ช่วงวันที่ ${flow.scope.from ?? ''} ถึง ${flow.scope.to ?? ''}` : `โครงการ ${flow.scope.projectCodes.join(', ')}`}
        {step1Meta ? ` · ${PROBLEM_TYPE_LABEL[step1Meta.problemType]}` : ''}
        {step1Meta?.process ? ` · Process ${step1Meta.process}` : ''}
        {isSingleProblem
          ? ` · ผ่านแล้ว ${String(singleDone)}/4 ขั้น`
          : ` · เทคนิค ${formatSelectedTechniques(selectedTechniques)} · ผ่านแล้ว ${String(uiCompleted)}/8 ขั้น`}
      </p>
      {!flow.canEdit && (
        <p className="banner banner-warning" role="note" data-testid="read-only">
          คุณดูได้อย่างเดียว (แก้ไขได้เฉพาะ{flow.level === 'ORGANIZATION' ? ' EPG/ผู้ดูแลระบบ' : 'สมาชิกโครงการที่เป็นผู้วิเคราะห์/PM/ผู้รายงาน'})
        </p>
      )}
      <WorkflowStepper
        steps={FLOW_STEPS}
        phases={isSingleProblem ? SINGLE_PROBLEM_PHASES : WORKFLOW_PHASES}
        current={step}
        completed={uiCompleted}
        onSelect={go}
      />
      {step === 1 && (
        <Step1Scope
          key={key}
          flow={flow}
          canEdit={flow.canEdit}
          selectedTechniques={selectedTechniques}
          onTechniquesSaved={(nextTechniques) => {
            setSelectedTechniquesByFlow((prev) => ({ ...prev, [flow.id]: nextTechniques }));
          }}
          onMetadataSaved={(nextMeta) => {
            setStep1MetaByFlow((prev) => ({ ...prev, [flow.id]: nextMeta }));
          }}
          onAutoSaved={props.onAutoSaved}
          onSaved={props.onSaved}
        />
      )}
      {step === 2 && <Step2Problems key={key} {...props} />}
      {step === 3 && <Step3Grouping key={key} {...props} />}
      {step === 4 && (
        <Step4Calculation
          key={key}
          {...props}
          selectedTechniques={selectedTechniques}
          primaryTechnique={primaryTechnique}
          onPrimaryTechniqueChange={(tech) => {
            setPrimaryTechByFlow((prev) => ({ ...prev, [flow.id]: tech }));
          }}
          onEditTechniques={() => {
            go(1);
          }}
        />
      )}
      {step === 5 && <Step5Selection key={key} {...props} primaryTechnique={primaryTechnique} />}
      {step === 6 && <Step6RootCause key={key} {...props} />}
      {step === 7 && <Step8Actions key={key} {...props} />}
      {step === 8 && <Step9Effectiveness key={key} {...props} />}
    </div>
  );
}
