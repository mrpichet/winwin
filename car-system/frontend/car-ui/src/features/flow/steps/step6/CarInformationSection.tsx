import {
  calculateCarEffortManDays,
  type CarInformationState,
  type CarTeamMemberRow,
} from './step6Storage';

export interface CarInformationSectionProps {
  state: CarInformationState;
  canEdit: boolean;
  onChange: (next: CarInformationState) => void;
}

/**
 * ส่วนหัว CAR Information และ CAR Team Member ในรูปแบบ Form/Card ที่สะอาดตา (ไม่ใช้ตารางแข็ง)
 * แสดงเหนือแท็บผลวิเคราะห์สาเหตุราก (Fishbone / 5 Whys / FMEA).
 */
export function CarInformationSection({ state, canEdit, onChange }: CarInformationSectionProps) {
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

  return (
    <section
      className="card car-info-card"
      aria-label="CAR Information และ CAR Team Member"
      data-testid="car-info-section"
    >
      {/* Section A: CAR Information */}
      <div className="car-info-section-head">
        <h3>CAR Information</h3>
      </div>

      <div className="car-info-form">
        {/* Row 1: 2 columns */}
        <div className="car-info-grid-2">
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
        </div>

        {/* Row 2: Full width */}
        <label className="field">
          <span>CAR Topic</span>
          <textarea
            rows={2}
            aria-label="CAR Topic"
            data-testid="car-info-topic"
            value={state.carTopic}
            disabled={!canEdit}
            onChange={(e) => {
              patch({ carTopic: e.target.value });
            }}
          />
        </label>

        {/* Row 3: 4 columns inline for Date & Effort */}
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
      </div>

      {/* Section B: CAR Team Member */}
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
    </section>
  );
}
