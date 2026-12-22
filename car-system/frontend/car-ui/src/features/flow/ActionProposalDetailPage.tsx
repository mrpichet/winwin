import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage } from '../../api/errors';
import { getFlow } from '../../api/flowApi';
import { getActionProposalApi, saveActionProposalApi } from '../../api/flowWorkspaceApi';
import { formatCarCode } from '../../api/flowTypes';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { EmptyState, ErrorState, Skeleton } from '../../components/States';
import { useAsync, useErrorText } from '../../lib/hooks';

export type ActionProposalStatus = 'Open' | 'In Progress' | 'Complete';

export interface ActionProposalInfoRecord {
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

const AP_STATUS_OPTIONS: readonly { value: ActionProposalStatus; label: string }[] = [
  { value: 'Open', label: 'Open (รอดำเนินการ)' },
  { value: 'In Progress', label: 'In Progress (กำลังดำเนินการ)' },
  { value: 'Complete', label: 'Complete (เสร็จสิ้น)' },
];

const AP_STORAGE_PREFIX = 'car-flow:ap-info-v2:';

function emptyApRecord(apId: string): ActionProposalInfoRecord {
  return {
    apId,
    actionProposalName: '',
    originator: '',
    problem: '',
    problemDescription: '',
    rootCause: '',
    rootCauseCategory: '',
    phaseOriginated: '',
    phaseFound: '',
    implementationStrategy: '',
    stepOfActionProposal: '',
    status: 'Open',
  };
}

function loadApInfo(flowId: string, apId: string): ActionProposalInfoRecord {
  const blank = emptyApRecord(apId);
  try {
    const raw = window.localStorage.getItem(`${AP_STORAGE_PREFIX}${flowId}:${apId}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        return {
          apId,
          actionProposalName: typeof rec.actionProposalName === 'string' ? rec.actionProposalName : '',
          originator: typeof rec.originator === 'string' ? rec.originator : '',
          problem: typeof rec.problem === 'string' ? rec.problem : '',
          problemDescription: typeof rec.problemDescription === 'string' ? rec.problemDescription : '',
          rootCause: typeof rec.rootCause === 'string' ? rec.rootCause : '',
          rootCauseCategory: typeof rec.rootCauseCategory === 'string' ? rec.rootCauseCategory : '',
          phaseOriginated: typeof rec.phaseOriginated === 'string' ? rec.phaseOriginated : '',
          phaseFound: typeof rec.phaseFound === 'string' ? rec.phaseFound : '',
          implementationStrategy: typeof rec.implementationStrategy === 'string' ? rec.implementationStrategy : '',
          stepOfActionProposal: typeof rec.stepOfActionProposal === 'string' ? rec.stepOfActionProposal : '',
          status:
            rec.status === 'In Progress' || rec.status === 'Complete' || rec.status === 'Open'
              ? rec.status
              : 'Open',
        };
      }
    }
  } catch {
    // Fall back to blank record
  }
  return blank;
}

function saveApInfo(flowId: string, record: ActionProposalInfoRecord): void {
  try {
    window.localStorage.setItem(`${AP_STORAGE_PREFIX}${flowId}:${record.apId}`, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

function ActionProposalEditor({
  flowId,
  flowCode,
  apId,
  initialRecord,
  canEdit,
}: {
  flowId: string;
  flowCode: string;
  apId: string;
  initialRecord: ActionProposalInfoRecord;
  canEdit: boolean;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState<ActionProposalInfoRecord>(initialRecord);
  const [saving, setSaving] = useState(false);

  const patch = (partial: Partial<ActionProposalInfoRecord>) => {
    setForm((prev) => ({ ...prev, ...partial }));
  };

  const backToStep6 = () => {
    void navigate(`/flows/${encodeURIComponent(flowId)}?step=6`);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await saveActionProposalApi(flowId, apId, form);
      saveApInfo(flowId, saved);
      setForm(saved);
      toast.show(`บันทึก ${apId} ลงฐานข้อมูลเรียบร้อยแล้ว`);
    } catch (reason) {
      saveApInfo(flowId, form);
      toast.show(`บันทึกไม่สำเร็จ: ${errorMessage(reason)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page" data-testid="ap-detail-page">
      <nav className="breadcrumb" aria-label="เส้นทาง">
        <Link to={`/flows/${encodeURIComponent(flowId)}?step=6`}>
          {flowCode} · ขั้นที่ 6 วิเคราะห์สาเหตุราก
        </Link>{' '}
        / {apId}
      </nav>

      <div className="page-head">
        <div>
          <h1 data-testid="ap-detail-heading">Action Proposal · {apId}</h1>
          <p className="muted">รายละเอียด Action Proposal Information</p>
        </div>
      </div>

      <section className="card ap-info-card" aria-labelledby="ap-info-h" data-testid="ap-info-card">
        <div className="car-info-header">
          <strong id="ap-info-h">Action Proposal Information</strong>
        </div>

        <fieldset disabled={!canEdit} className="ap-info-body">
          {/* Row 1: 3 columns inline */}
          <div className="ap-grid-3">
            <label className="field">
              <span>Action Proposal No.</span>
              <input
                type="text"
                readOnly
                className="ap-readonly-input"
                data-testid="ap-no-display"
                value={form.apId}
              />
            </label>
            <label className="field">
              <span>Action Proposal Name</span>
              <input
                type="text"
                data-testid="ap-name-input"
                value={form.actionProposalName}
                maxLength={200}
                onChange={(e) => {
                  patch({ actionProposalName: e.target.value });
                }}
              />
            </label>
            <label className="field">
              <span>Originator</span>
              <input
                type="text"
                data-testid="ap-originator-input"
                value={form.originator}
                maxLength={200}
                onChange={(e) => {
                  patch({ originator: e.target.value });
                }}
              />
            </label>
          </div>

          {/* Row 2: Problem (full width) */}
          <label className="field">
            <span>Problem</span>
            <input
              type="text"
              data-testid="ap-problem-input"
              value={form.problem}
              maxLength={500}
              onChange={(e) => {
                patch({ problem: e.target.value });
              }}
            />
          </label>

          {/* Row 3: Problem Description (full width) */}
          <label className="field">
            <span>Problem Description</span>
            <textarea
              rows={3}
              data-testid="ap-problem-desc-input"
              value={form.problemDescription}
              maxLength={2000}
              onChange={(e) => {
                patch({ problemDescription: e.target.value });
              }}
            />
          </label>

          {/* Row 4: 2 columns inline */}
          <div className="ap-grid-2">
            <label className="field">
              <span>Root cause</span>
              <input
                type="text"
                data-testid="ap-root-cause-input"
                value={form.rootCause}
                maxLength={500}
                onChange={(e) => {
                  patch({ rootCause: e.target.value });
                }}
              />
            </label>
            <label className="field">
              <span>Root cause Category</span>
              <input
                type="text"
                data-testid="ap-root-cause-category-input"
                value={form.rootCauseCategory}
                maxLength={200}
                onChange={(e) => {
                  patch({ rootCauseCategory: e.target.value });
                }}
              />
            </label>
          </div>

          {/* Row 5: 2 columns inline */}
          <div className="ap-grid-2">
            <label className="field">
              <span>Phase Originated</span>
              <input
                type="text"
                data-testid="ap-phase-originated-input"
                value={form.phaseOriginated}
                maxLength={200}
                onChange={(e) => {
                  patch({ phaseOriginated: e.target.value });
                }}
              />
            </label>
            <label className="field">
              <span>Phase Found</span>
              <input
                type="text"
                data-testid="ap-phase-found-input"
                value={form.phaseFound}
                maxLength={200}
                onChange={(e) => {
                  patch({ phaseFound: e.target.value });
                }}
              />
            </label>
          </div>

          {/* Row 6: Implementation Strategy (full width) */}
          <label className="field">
            <span>Implementation Strategy</span>
            <textarea
              rows={4}
              data-testid="ap-strategy-input"
              value={form.implementationStrategy}
              maxLength={4000}
              onChange={(e) => {
                patch({ implementationStrategy: e.target.value });
              }}
            />
          </label>

          {/* Row 7: Step of Action Proposal (full width) */}
          <label className="field">
            <span>Step of Action Proposal</span>
            <textarea
              rows={4}
              data-testid="ap-steps-input"
              value={form.stepOfActionProposal}
              maxLength={4000}
              onChange={(e) => {
                patch({ stepOfActionProposal: e.target.value });
              }}
            />
          </label>

          {/* Row 8: Action Proposal Status */}
          <div className="ap-grid-3">
            <label className="field">
              <span>Action Proposal Status</span>
              <select
                data-testid="ap-status-select"
                value={form.status}
                onChange={(e) => {
                  patch({ status: e.target.value as ActionProposalStatus });
                }}
              >
                {AP_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <div className="flow-nav ap-info-footer">
          <button type="button" className="btn btn-secondary" data-testid="ap-back-btn" onClick={backToStep6}>
            กลับ
          </button>
          {canEdit && (
            <button
              type="button"
              className="btn btn-primary"
              data-testid="ap-save-btn"
              disabled={saving}
              onClick={() => {
                void handleSave();
              }}
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * หน้ารายละเอียด Action Proposal เฉพาะรายการ (เช่น AP#01, AP#02) ที่เชื่อมโยงจาก Step 6
 * (Fishbone / 5 Whys Detail Summary Table และ FMEA).
 */
export function ActionProposalDetailPage() {
  const { id = '', apId = '' } = useParams();
  const { actor } = useSession();
  const decodedApId = decodeURIComponent(apId);
  const state = useAsync(async (s) => {
    const [flow, serverRecord] = await Promise.all([
      getFlow(id, s),
      getActionProposalApi(id, decodedApId, s).catch(() => null),
    ]);
    const initialRecord = serverRecord ?? loadApInfo(flow.id, decodedApId);
    if (serverRecord) {
      saveApInfo(flow.id, serverRecord);
    }
    return { flow, initialRecord };
  }, [id, decodedApId, actor?.id]);
  const error = useErrorText(state.error);
  const flow = state.data?.flow;

  if (state.loading && !flow) return <Skeleton rows={6} />;
  if (error && !flow) return <ErrorState message={error} onRetry={state.reload} />;
  if (!flow || !state.data) return <EmptyState title="ไม่พบ CAR Flow" />;

  return (
    <ActionProposalEditor
      key={`${flow.id}-${decodedApId}`}
      flowId={flow.id}
      flowCode={formatCarCode(flow.code)}
      apId={decodedApId}
      initialRecord={state.data.initialRecord}
      canEdit={flow.canEdit}
    />
  );
}
