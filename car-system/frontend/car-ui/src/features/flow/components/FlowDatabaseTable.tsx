import { Link } from 'react-router';
import { formatCarCode, formatProjectCodesLabel, type FlowListItem } from '../../../api/flowTypes';
import type { FlowCategory } from '../flowCategories';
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

const CAR_INFO_KEY_PREFIX = 'car-flow:step6:car-info:';

function readMeetingDate(flowId: string): string {
  try {
    const raw = window.localStorage.getItem(`${CAR_INFO_KEY_PREFIX}${flowId}`);
    if (!raw) return '—';
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const val = (parsed as Record<string, unknown>).meetingDate;
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  } catch {
    // Ignore storage errors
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
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2m3 0-1 14H6L5 6" />
                    <path d="M10 11v5m4-5v5" />
                  </svg>
                </button>
              )}
            </header>

            <dl className="car-db-meta-grid">
              <div className="car-db-meta-item">
                <dt>Project Code</dt>
                <dd>{formatProjectCodesLabel(f.scopeLabel)}</dd>
              </div>
              <div className="car-db-meta-item">
                <dt>Product</dt>
                <dd className="muted">—</dd>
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
