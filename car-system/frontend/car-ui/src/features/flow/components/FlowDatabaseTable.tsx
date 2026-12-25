import { Link } from 'react-router';
import { formatCarCode, formatProjectCodesLabel, type FlowListItem } from '../../../api/flowTypes';
import { TrashIcon } from '../../../components/TrashIcon';
import { readStorageJson } from '../../../lib/storage';
import type { FlowCategory } from '../flowCategories';
import { FLOW_STORAGE_KEYS } from '../flowConstants';
import { loadStep1Metadata } from '../step1Metadata';

export interface FlowDatabaseTableProps {
  items: readonly FlowListItem[];
  category: FlowCategory;
  caption: string;
  onRequestDelete: (flow: FlowListItem) => void;
}

const ACTION_LEVEL_LABEL: Record<FlowCategory, string> = {
  organization: 'Organization',
  project: 'Project',
  product_service: 'Product',
};

export type CarWorkflowStatusLabel =
  | 'Initial CAR'
  | 'List Problems'
  | 'Categorize Problems'
  | 'Calculate and Analyze Problems'
  | 'Select Problems'
  | 'Analyze Root Cause & Propose Action Proposals';

export interface CarWorkflowStatus {
  label: CarWorkflowStatusLabel;
  tone: 'initial' | 'list' | 'categorize' | 'calculate' | 'select' | 'analyze';
}

/**
 * คำนวณสถานะขั้นตอนปัจจุบันของ CAR เพื่อแสดงเป็นป้าย Status (ชื่อภาษาอังกฤษในวงเล็บของแต่ละขั้น)
 * บนทั้ง 3 CAR Database.
 */
export function resolveCarWorkflowStatus(flow: Pick<FlowListItem, 'id' | 'completedStep'>): CarWorkflowStatus {
  if (flow.completedStep >= 5) {
    return { label: 'Analyze Root Cause & Propose Action Proposals', tone: 'analyze' };
  }
  if (flow.completedStep === 4) {
    return { label: 'Select Problems', tone: 'select' };
  }
  if (flow.completedStep === 3) {
    return { label: 'Calculate and Analyze Problems', tone: 'calculate' };
  }
  if (flow.completedStep === 2) {
    return { label: 'Categorize Problems', tone: 'categorize' };
  }
  if (flow.completedStep === 1) {
    return { label: 'List Problems', tone: 'list' };
  }
  return { label: 'Initial CAR', tone: 'initial' };
}

function readMeetingDate(flowId: string): string {
  const parsed = readStorageJson(`${FLOW_STORAGE_KEYS.step6CarInfo}${flowId}`);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const val = (parsed as Record<string, unknown>).meetingDate;
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '—';
}

/**
 * รายการ CAR Database แบบ Card List ที่สะอาดตา (แทนตารางขอบแข็ง)
 * - Organization / Project: 9 ฟิลด์ (รวม Project Duration)
 * - Product & Service: 10 ฟิลด์ (ตัด Project Duration ออก, เพิ่ม CAR Meeting Date และ Category)
 */
export function FlowDatabaseTable({
  items,
  category,
  caption,
  onRequestDelete,
}: FlowDatabaseTableProps) {
  const actionLevel = ACTION_LEVEL_LABEL[category];
  const isProductService = category === 'product_service';

  return (
    <div className="car-db-list" role="list" aria-label={caption} data-testid="flow-list">
      {items.map((f) => {
        const displayCode = formatCarCode(f.code);
        const meta = loadStep1Metadata(f.id, f.level);
        const duration =
          meta.periodFrom && meta.periodTo
            ? `${meta.periodFrom} – ${meta.periodTo}`
            : meta.periodFrom || meta.periodTo || '—';
        const meetingDate = isProductService ? readMeetingDate(f.id) : '—';
        const categoryLabel = (meta.singleProblemCategory ?? '').trim() || '—';
        const productLabel = (f.product ?? meta.product ?? '').trim() || '—';
        const status = resolveCarWorkflowStatus(f);

        return (
          <article key={f.id} className="card car-db-card" role="listitem" data-testid={`car-card-${f.id}`}>
            <header className="car-db-card-head">
              <div className="car-db-card-title-group">
                <Link to={`/flows/${encodeURIComponent(f.id)}`} className="car-db-id-badge">
                  {displayCode}
                </Link>
                <Link to={`/flows/${encodeURIComponent(f.id)}`} className="car-db-name-link">
                  {f.title}
                </Link>
                <span className="pill pill-system">{actionLevel}</span>
              </div>

              <div className="car-db-card-actions">
                <span
                  className={`car-status-badge car-status-${status.tone}`}
                  data-testid={`car-status-${f.id}`}
                >
                  {status.label}
                </span>
                {f.canEdit && (
                  <button
                    type="button"
                    className="btn flow-delete-button"
                    aria-label={`ลบ CAR ${displayCode}`}
                    title={`ลบ ${displayCode}`}
                    onClick={() => {
                      onRequestDelete(f);
                    }}
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
            </header>

            <dl className="car-db-meta-grid">
              <div className="car-db-meta-item">
                <dt>Project Code</dt>
                <dd>{formatProjectCodesLabel(f.scopeLabel)}</dd>
              </div>
              <div className="car-db-meta-item">
                <dt>Product</dt>
                <dd
                  className={productLabel === '—' ? 'muted' : undefined}
                  data-testid={`car-product-${f.id}`}
                >
                  {productLabel}
                </dd>
              </div>
              <div className="car-db-meta-item">
                <dt>Customer</dt>
                <dd className="muted">—</dd>
              </div>
              {isProductService ? (
                <>
                  <div className="car-db-meta-item">
                    <dt>CAR Meeting Date</dt>
                    <dd className={meetingDate === '—' ? 'muted' : undefined}>{meetingDate}</dd>
                  </div>
                  <div className="car-db-meta-item">
                    <dt>Category</dt>
                    <dd className={categoryLabel === '—' ? 'muted' : undefined}>{categoryLabel}</dd>
                  </div>
                </>
              ) : (
                <div className="car-db-meta-item">
                  <dt>Project Duration</dt>
                  <dd className={duration === '—' ? 'muted' : undefined}>{duration}</dd>
                </div>
              )}
              <div className="car-db-meta-item">
                <dt>PM Name</dt>
                <dd className="muted">—</dd>
              </div>
              <div className="car-db-meta-item">
                <dt>Cause</dt>
                <dd className="muted">—</dd>
              </div>
            </dl>
          </article>
        );
      })}
    </div>
  );
}
