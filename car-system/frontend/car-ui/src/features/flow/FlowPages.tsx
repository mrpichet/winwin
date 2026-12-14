import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { deleteFlow, getFlow, listFlows } from '../../api/flowApi';
import { errorMessage } from '../../api/errors';
import { FLOW_STEPS, TECHNIQUE_LABEL, type FlowDetail, type FlowListItem } from '../../api/flowTypes';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { FlowStepper } from '../../components/FlowStepper';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { formatDateTime } from '../../lib/date';
import { useAsync, useErrorText } from '../../lib/hooks';
import { LEVEL_LABEL } from '../../lib/labels';
import type { StepProps } from './stepKit';
import { Step1Scope } from './steps/Step1Scope';
import { Step2Problems } from './steps/Step2Problems';
import { Step3Grouping } from './steps/Step3Grouping';
import { Step4Calculation } from './steps/Step4Calculation';
import { Step5Selection } from './steps/Step5Selection';
import { Step6RootCause } from './steps/Step6RootCause';
import { Step7Causes } from './steps/Step7Causes';
import { Step8Actions } from './steps/Step8Actions';
import { Step9Effectiveness } from './steps/Step9Effectiveness';

/**
 * รายการ CAR Flow (Organization และ Project CAR) ที่ผู้ใช้มีสิทธิ์ดู.
 * @returns JSX
 */
export function FlowListPage() {
  // Step 1: โหลดรายการ (โหลดใหม่เมื่อเปลี่ยนผู้กระทำ เพราะสิทธิ์ต่างกัน)
  const { actor, yearFormat } = useSession();
  const state = useAsync((s) => listFlows(s), [actor?.id]);
  const error = useErrorText(state.error);
  const toast = useToast();
  const [deleting, setDeleting] = useState<FlowListItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteFlow(deleting.id, deleting.version);
      toast.show(`ลบ CAR Flow ${deleting.code} แล้ว`);
      setDeleting(null);
      state.reload();
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };
  // Step 2: render
  return (
    <div className="page">
      <div className="page-head">
        <h1>CAR Flow (Organization / Project)</h1>
        <Link to="/flows/new" className="btn btn-primary" data-testid="new-flow">
          สร้าง CAR Flow
        </Link>
      </div>
      {state.loading && !state.data && <Skeleton rows={4} />}
      {error && <ErrorState message={error} onRetry={state.reload} />}
      {state.data?.length === 0 && <EmptyState title="ยังไม่มี CAR Flow ที่คุณมีสิทธิ์ดู" />}
      {state.data && state.data.length > 0 && (
        <div className="table-wrap">
          <table className="table" data-testid="flow-list">
            <caption className="visually-hidden">รายการ CAR Flow</caption>
            <thead>
              <tr>
                <th scope="col">รหัส</th>
                <th scope="col">ชื่อ</th>
                <th scope="col">ระดับ</th>
                <th scope="col">ขอบเขต</th>
                <th scope="col">ความคืบหน้า</th>
                <th scope="col">แก้ไขล่าสุด</th>
                <th scope="col" className="flow-action-cell"><span className="visually-hidden">การทำงาน</span></th>
              </tr>
            </thead>
            <tbody>
              {state.data.map((f) => (
                <tr key={f.id}>
                  <td>
                    <Link to={`/flows/${encodeURIComponent(f.id)}`}>{f.code}</Link>
                  </td>
                  <td>{f.title}</td>
                  <td>{LEVEL_LABEL[f.level]}</td>
                  <td>{f.scopeLabel}</td>
                  <td>
                    <progress max={9} value={f.completedStep} aria-label={`ผ่านแล้ว ${String(f.completedStep)} จาก 9 ขั้น`} /> {f.completedStep}/9
                  </td>
                  <td>{formatDateTime(f.updatedAt, yearFormat)}</td>
                  <td className="flow-action-cell">
                    {f.canEdit && (
                      <button
                        type="button"
                        className="btn flow-delete-button"
                        aria-label={`ลบ CAR Flow ${f.code}`}
                        title={`ลบ ${f.code}`}
                        onClick={() => { setDeleting(f); }}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 6h18" />
                          <path d="M8 6V4h8v2m3 0-1 14H6L5 6" />
                          <path d="M10 11v5m4-5v5" />
                        </svg>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={`ยืนยันลบ CAR Flow ${deleting?.code ?? ''}`}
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
 * หน้าสร้าง CAR Flow (ขั้นที่ 1) — สร้างเสร็จแล้วไปขั้นที่ 2.
 * @returns JSX
 */
export function NewFlowPage() {
  // Step 1: hooks
  const navigate = useNavigate();
  const toast = useToast();
  const { actor } = useSession();
  // Step 2: render
  return (
    <div className="page">
      <nav className="breadcrumb" aria-label="เส้นทาง">
        <Link to="/flows">CAR Flow</Link> / สร้างใหม่
      </nav>
      <h1>สร้าง CAR Flow</h1>
      {!actor && <p className="banner banner-warning">โปรดเลือก &quot;ทำงานในนามของ&quot; ก่อนสร้าง</p>}
      <FlowStepper steps={FLOW_STEPS} current={1} completed={0} onSelect={() => undefined} />
      <Step1Scope
        flow={null}
        canCreateOrganization={actor?.roles.some((role) => role === 'EPG' || role === 'ADMIN') ?? false}
        onSaved={(f) => {
          toast.show(`สร้าง ${f.code} แล้ว — ระบบดึงปัญหาในขอบเขต ${String(f.problems.length)} รายการ`);
          void navigate(`/flows/${encodeURIComponent(f.id)}?step=2`);
        }}
      />
    </div>
  );
}

/**
 * หน้า CAR Flow: Stepper 9 ขั้น + ฟอร์มของขั้นที่เลือก (ไปได้เฉพาะขั้นที่ผ่านแล้วและขั้นถัดไป).
 * @returns JSX
 */
export function FlowDetailPage() {
  // Step 1: โหลด flow และขั้นจาก URL
  const { id = '' } = useParams();
  const { actor } = useSession();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const state = useAsync((s) => getFlow(id, s), [id, actor?.id]);
  const error = useErrorText(state.error);
  const flow = state.data;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const requested = Number(params.get('step'));
  const maxStep = flow ? Math.min(9, flow.completedStep + 1) : 1;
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
  // Step 4: props ของขั้น
  const props: StepProps = {
    flow,
    onSaved: (f: FlowDetail, next: boolean) => {
      state.setData(f);
      toast.show('บันทึกแล้ว');
      if (next) go(Math.min(9, step + 1));
    },
    onNext: () => {
      go(Math.min(9, step + 1));
    },
    onBack: () => {
      go(Math.max(1, step - 1));
    },
  };
  const key = `${String(step)}-${String(flow.version)}`;
  // Step 5: render
  return (
    <div className="page">
      <nav className="breadcrumb" aria-label="เส้นทาง">
        <Link to="/flows">CAR Flow</Link> / {flow.code}
      </nav>
      <div className="page-head">
        <h1 ref={headingRef} tabIndex={-1} data-testid="flow-heading">
          {flow.code} · {flow.title}
        </h1>
        <div className="button-row">
          <button type="button" className="btn" disabled={exportBusy} onClick={() => { void exportWorkbook(); }}>
            {exportBusy ? 'กำลังส่งออก…' : 'Export Excel'}
          </button>
          <button type="button" className="btn" onClick={state.reload}>
            โหลดข้อมูลล่าสุด
          </button>
        </div>
      </div>
      <p className="muted" data-testid="flow-meta">
        {LEVEL_LABEL[flow.level]} ·{' '}
        {flow.scope.mode === 'DATE_RANGE' ? `ช่วงวันที่ ${flow.scope.from ?? ''} ถึง ${flow.scope.to ?? ''}` : `โครงการ ${flow.scope.projectCodes.join(', ')}`} · เทคนิค{' '}
        {TECHNIQUE_LABEL[flow.technique]} · ผ่านแล้ว {flow.completedStep}/9 ขั้น
      </p>
      {!flow.canEdit && (
        <p className="banner banner-warning" role="note" data-testid="read-only">
          คุณดูได้อย่างเดียว (แก้ไขได้เฉพาะ{flow.level === 'ORGANIZATION' ? ' EPG/ผู้ดูแลระบบ' : 'สมาชิกโครงการที่เป็นผู้วิเคราะห์/PM/ผู้รายงาน'})
        </p>
      )}
      <FlowStepper steps={FLOW_STEPS} current={step} completed={flow.completedStep} onSelect={go} />
      {step === 1 && <Step1Scope key={key} flow={flow} canEdit={flow.canEdit} onSaved={props.onSaved} />}
      {step === 2 && <Step2Problems key={key} {...props} />}
      {step === 3 && <Step3Grouping key={key} {...props} />}
      {step === 4 && <Step4Calculation key={key} {...props} />}
      {step === 5 && <Step5Selection key={key} {...props} />}
      {step === 6 && <Step6RootCause key={key} {...props} />}
      {step === 7 && <Step7Causes key={key} {...props} />}
      {step === 8 && <Step8Actions key={key} {...props} />}
      {step === 9 && <Step9Effectiveness key={key} {...props} />}
    </div>
  );
}
