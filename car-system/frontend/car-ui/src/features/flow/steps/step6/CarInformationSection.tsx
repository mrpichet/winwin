import { useState } from 'react';
import {
  calculateCarEffortManDays,
  type CarInformationState,
  type CarTeamMemberRow,
} from './step6Storage';

export interface CarInformationSectionProps {
  flowCode?: string;
  variant?: 'full' | 'calculation';
  state: CarInformationState;
  canEdit: boolean;
  onChange: (next: CarInformationState) => void;
}

/**
 * ส่วนหัว CAR Information (ย่อ/ขยายได้ในรูปแบบแถบหัวข้อสีเข้มเหมือน 5 Whys)
 * - variant="calculation" (หน้าคำนวณวิเคราะห์): แสดงเฉพาะ Product/Project Name, Approved Date, Approved by และ CAR Detail
 * - variant="full" (หน้าวิเคราะห์สาเหตุราก): แสดงข้อมูลครบชุดพร้อม CAR Meeting Date, Effort และ CAR Team Member
 */
export function CarInformationSection({
  flowCode,
  variant = 'full',
  state,
  canEdit,
  onChange,
}: CarInformationSectionProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const isCalculation = variant === 'calculation';
  const effortManDays = calculateCarEffortManDays(state.attendeesCount, state.durationMinutes);

  const patch = (partial: Partial<CarInformationState>) => {
    onChange({ ...state, ...partial });
  };

  const patchMember = (index: number, partial: Partial<CarTeamMemberRow>) => {
    patch({
      members: state.members.map((m, i) => (i === index ? { ...m, ...partial } : m)),
    });
  };

  const addMember = () => {
    const nextMembers: CarTeamMemberRow[] = [
      ...state.members,
      { id: `tm-${String(Date.now())}-${String(state.members.length + 1)}`, name: '', role: '' },
    ];
    patch({ members: nextMembers });
  };

  const removeMember = (index: number) => {
    patch({ members: state.members.filter((_, i) => i !== index) });
  };

  const summaryParts: string[] = [];
  if (state.approvedBy && state.approvedBy.trim()) {
    summaryParts.push(`Approved By: ${state.approvedBy.trim()}`);
  }
  if (state.approvedDate && state.approvedDate.trim()) {
    summaryParts.push(`Approved Date: ${state.approvedDate.trim()}`);
  }
  const summaryText =
    summaryParts.length > 0
      ? summaryParts.join(' · ')
      : isCollapsed
        ? 'คลิกเพื่อขยาย'
        : 'คลิกเพื่อย่อ';

  return (
    <section
      className="fishbone-card car-info-collapsible"
      aria-label={isCalculation ? 'CAR Information' : 'CAR Information และ CAR Team Member'}
      data-testid="car-info-section"
    >
      <div className="fishbone-banner">
        <button
          type="button"
          className="fishbone-banner-toggle"
          aria-expanded={!isCollapsed}
          data-testid="car-info-toggle"
          onClick={() => {
            setIsCollapsed((prev) => !prev);
          }}
        >
          <span className="fishbone-banner-caret" aria-hidden="true">
            {isCollapsed ? '▶' : '▼'}
          </span>
          <span className="fishbone-banner-title">
            {flowCode ? `${flowCode} — ` : ''}CAR Information
          </span>
        </button>
        <span className="fishbone-banner-count" data-testid="car-info-summary">
          {summaryText}
        </span>
      </div>

      {!isCollapsed && (
        <div className="car-info-body" data-testid="car-info-body">
          <div className="car-info-form">
            {/* Row 1: 3 columns */}
            <div className="car-info-grid-3">
              <label className="field">
                <span>Product/Project Name</span>
                <input
                  type="text"
                  readOnly
                  className="ap-readonly-input"
                  aria-label="Product/Project Name"
                  data-testid="car-info-project"
                  value={state.productProjectName}
                />
              </label>

              {isCalculation ? (
                <label className="field">
                  <span>Approved Date</span>
                  <input
                    type="date"
                    aria-label="Approved Date"
                    data-testid="car-info-approved-date"
                    value={state.approvedDate ?? ''}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patch({ approvedDate: e.target.value });
                    }}
                  />
                </label>
              ) : (
                <label className="field">
                  <span>Issue ID (ถ้ามี)</span>
                  <input
                    type="text"
                    aria-label="Issue ID (ถ้ามี)"
                    data-testid="car-info-issue-id"
                    value={state.issueId}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patch({ issueId: e.target.value });
                    }}
                  />
                </label>
              )}

              <label className="field">
                <span>Approved By</span>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="ชื่อผู้อนุมัติ"
                  aria-label="Approved By"
                  data-testid="car-info-approved-by"
                  value={state.approvedBy ?? ''}
                  disabled={!canEdit}
                  onChange={(e) => {
                    patch({ approvedBy: e.target.value });
                  }}
                />
              </label>
            </div>

            {/* Row 2: Full width (CAR Detail on Step 4, CAR Topic on Step 6) */}
            <label className="field">
              <span>{isCalculation ? 'CAR Detail' : 'CAR Topic'}</span>
              <textarea
                rows={2}
                aria-label={isCalculation ? 'CAR Detail' : 'CAR Topic'}
                data-testid="car-info-topic"
                value={state.carTopic}
                disabled={!canEdit}
                onChange={(e) => {
                  patch({ carTopic: e.target.value });
                }}
              />
            </label>

            {/* Row 3 (Step 6 only): 4 columns inline for Date & Effort */}
            {!isCalculation && (
              <div className="car-info-grid-4" data-testid="car-effort-row">
                <label className="field">
                  <span>CAR Meeting Date</span>
                  <input
                    type="date"
                    aria-label="CAR Meeting Date"
                    data-testid="car-info-date"
                    value={state.meetingDate}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patch({ meetingDate: e.target.value });
                    }}
                  />
                </label>

                <label className="field">
                  <span>จำนวนผู้เข้าประชุม (คน)</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="num"
                    data-testid="car-info-attendees"
                    value={state.attendeesCount}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patch({ attendeesCount: e.target.value });
                    }}
                  />
                </label>

                <label className="field">
                  <span>ระยะเวลาที่ใช้ประชุม (นาที)</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    className="num"
                    data-testid="car-info-duration"
                    value={state.durationMinutes}
                    disabled={!canEdit}
                    onChange={(e) => {
                      patch({ durationMinutes: e.target.value });
                    }}
                  />
                </label>

                <div className="field">
                  <span>รวม CAR Effort (Man-days)</span>
                  <div className="car-effort-metric-box" data-testid="car-info-effort">
                    {effortManDays}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section B (Step 6 only): CAR Team Member */}
          {!isCalculation && (
            <div className="car-member-block">
              <div className="car-member-head">
                <h4>CAR Team Member</h4>
                {canEdit && (
                  <button
                    type="button"
                    className="btn btn-secondary car-member-add-btn"
                    data-testid="car-member-add"
                    onClick={addMember}
                  >
                    + เพิ่มสมาชิก
                  </button>
                )}
              </div>

              {state.members.length === 0 ? (
                <p className="muted">ยังไม่มีรายชื่อสมาชิก — กด “+ เพิ่มสมาชิก”</p>
              ) : (
                <div className="car-member-list" data-testid="car-member-list">
                  {state.members.map((member, idx) => (
                    <div key={member.id} className="car-member-row" data-testid={`car-member-row-${String(idx)}`}>
                      <span className="car-member-index" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        className="car-member-input"
                        aria-label={`ชื่อสมาชิกคนที่ ${String(idx + 1)}`}
                        data-testid={`car-member-name-${String(idx)}`}
                        placeholder="ชื่อ-นามสกุล"
                        value={member.name}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchMember(idx, { name: e.target.value });
                        }}
                      />
                      <input
                        type="text"
                        className="car-member-input"
                        aria-label={`บทบาทสมาชิกคนที่ ${String(idx + 1)}`}
                        data-testid={`car-member-role-${String(idx)}`}
                        placeholder="บทบาท / ตำแหน่ง"
                        value={member.role}
                        disabled={!canEdit}
                        onChange={(e) => {
                          patchMember(idx, { role: e.target.value });
                        }}
                      />
                      {canEdit && (
                        <button
                          type="button"
                          className="group-item-remove"
                          data-testid={`car-member-del-${String(idx)}`}
                          aria-label={`ลบสมาชิกคนที่ ${String(idx + 1)}`}
                          title="ลบสมาชิก"
                          onClick={() => {
                            removeMember(idx);
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
