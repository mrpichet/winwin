import { useState } from 'react';
import { saveActions } from '../../../api/flowApi';
import { KIND_LABEL, type FlowAction } from '../../../api/flowTypes';
import { useSession } from '../../../app/session';
import { formatDate, todayIso } from '../../../lib/date';
import { formatNumber } from '../../../lib/format';
import { validateActions } from '../flowValidation';
import { nextId, StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

/**
 * มาตรการว่าง.
 * @param id รหัส
 * @returns มาตรการ
 */
function blank(id: string): FlowAction {
  // Step 1: ค่าเริ่มต้น
  return { id, title: '', details: '', ownerId: '', dueDate: null, causeIds: [] };
}

/**
 * ขั้นที่ 8: มาตรการหลายรายการ (ผู้รับผิดชอบ กำหนดเสร็จ รายละเอียด สาเหตุที่แก้) และ Action Proposal Summary ก่อนยืนยัน.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step8Actions({ flow, onSaved, onBack }: StepProps) {
  // Step 1: state
  const session = useSession();
  const [actions, setActions] = useState<FlowAction[]>(() => (flow.actions.length ? flow.actions : [blank('act-1')]));
  const [confirm, setConfirm] = useState(flow.actionsConfirmed);
  const { busy, errors, run } = useStepSave();
  const users = session.users.filter((u) => u.active);
  const today = todayIso();
  const selectedIds = flow.selection?.groupIds ?? (flow.selection?.groupId ? [flow.selection.groupId] : []);
  const selectedGroups = selectedIds.map((id) => flow.groups.find((g) => g.id === id)).filter((g) => g !== undefined);
  const selectedScores = flow.analysis?.scores.filter((s) => selectedIds.includes(s.groupId)) ?? [];
  const selectedNames = selectedGroups.map((g) => g.name).join(' → ');
  const selectedFrequency = selectedScores.reduce((sum, score) => sum + score.frequency, 0);
  const selectedScore = selectedScores.reduce((sum, score) => sum + score.score, 0);
  const update = (i: number, p: Partial<FlowAction>) => {
    setActions((as) => as.map((a, j) => (j === i ? { ...a, ...p } : a)));
  };
  const err = (i: number, k: string) => errors[`actions[${String(i)}].${k}`];
  // Step 2: บันทึก (ต้องยืนยันชุดมาตรการ)
  const submit = async () => {
    const body = actions.map((a) => ({ ...a, title: a.title.trim(), details: a.details?.trim() || null }));
    const check = validateActions(body, today);
    if (!confirm) check.confirm = 'กรุณาตรวจ Action Proposal Summary แล้วติ๊กยืนยันชุดมาตรการ';
    const saved = await run(check, () => saveActions(flow.id, flow.version, body, confirm));
    if (saved) onSaved(saved, true);
  };
  const lastDue = actions.map((a) => a.dueDate).filter((d): d is string => !!d).sort().at(-1) ?? null;
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step8-h" data-testid="step8">
      <h2 id="step8-h">ขั้นที่ 8: มาตรการแก้ไข</h2>
      <StepErrors errors={errors} keys={['actions', 'confirm', 'step']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        <ol className="stack">
          {actions.map((a, i) => (
            <li key={a.id} className="rc-item" data-testid={`action-${String(i)}`}>
              <div className="rc-meta">
                <strong>มาตรการที่ {i + 1}</strong>
                {actions.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-link"
                    aria-label={`ลบมาตรการที่ ${String(i + 1)}`}
                    onClick={() => {
                      setActions((as) => as.filter((_, j) => j !== i));
                    }}
                  >
                    ลบ
                  </button>
                )}
              </div>
              <label className={`field${err(i, 'title') ? ' field-error' : ''}`}>
                <span>ชื่อมาตรการ *</span>
                <input
                  data-testid={`action-title-${String(i)}`}
                  value={a.title}
                  maxLength={200}
                  aria-invalid={err(i, 'title') ? true : undefined}
                  onChange={(e) => {
                    update(i, { title: e.target.value });
                  }}
                />
                {err(i, 'title') && <small className="error-text">{err(i, 'title')}</small>}
              </label>
              <label className={`field${err(i, 'ownerId') ? ' field-error' : ''}`}>
                <span>ผู้รับผิดชอบ *</span>
                <select
                  data-testid={`action-owner-${String(i)}`}
                  value={a.ownerId}
                  aria-invalid={err(i, 'ownerId') ? true : undefined}
                  onChange={(e) => {
                    update(i, { ownerId: e.target.value });
                  }}
                >
                  <option value="">— เลือก —</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                {err(i, 'ownerId') && <small className="error-text">{err(i, 'ownerId')}</small>}
              </label>
              <label className={`field${err(i, 'dueDate') ? ' field-error' : ''}`}>
                <span>กำหนดเสร็จ *</span>
                <input
                  type="date"
                  min={today}
                  data-testid={`action-due-${String(i)}`}
                  value={a.dueDate ?? ''}
                  aria-invalid={err(i, 'dueDate') ? true : undefined}
                  onChange={(e) => {
                    update(i, { dueDate: e.target.value || null });
                  }}
                />
                {err(i, 'dueDate') && <small className="error-text">{err(i, 'dueDate')}</small>}
              </label>
              <label className={`field${err(i, 'details') ? ' field-error' : ''}`}>
                <span>รายละเอียด *</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  data-testid={`action-details-${String(i)}`}
                  value={a.details ?? ''}
                  aria-invalid={err(i, 'details') ? true : undefined}
                  onChange={(e) => {
                    update(i, { details: e.target.value });
                  }}
                />
                {err(i, 'details') && <small className="error-text">{err(i, 'details')}</small>}
              </label>
              <fieldset className="choice-row span-all">
                <legend>สาเหตุที่มาตรการนี้แก้ *</legend>
                {flow.causes.map((c) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      data-testid={`action-cause-${String(i)}-${c.id}`}
                      checked={a.causeIds.includes(c.id)}
                      onChange={() => {
                        update(i, { causeIds: a.causeIds.includes(c.id) ? a.causeIds.filter((x) => x !== c.id) : [...a.causeIds, c.id] });
                      }}
                    />
                    {c.text} <span className="pill">{c.kind === 'ESCAPE' ? 'Escape' : 'Occurrence'}</span>
                  </label>
                ))}
                {err(i, 'causeIds') && <small className="error-text">{err(i, 'causeIds')}</small>}
              </fieldset>
            </li>
          ))}
        </ol>
        <div className="button-row">
          <button
            type="button"
            className="btn"
            data-testid="add-action"
            onClick={() => {
              setActions((as) => [...as, blank(nextId('act-', as.map((a) => a.id)))]);
            }}
          >
            + เพิ่มมาตรการ
          </button>
        </div>

        <section className="card stack" aria-labelledby="proposal-h" data-testid="proposal">
          <h3 id="proposal-h">Action Proposal Summary</h3>
          <dl className="stat-inline">
            <div>
              <dt>ปัญหาที่แก้</dt>
              <dd>{selectedNames || '-'}</dd>
            </div>
            <div>
              <dt>ความถี่</dt>
              <dd>{selectedScores.length > 0 ? selectedFrequency : '-'}</dd>
            </div>
            <div>
              <dt>Score</dt>
              <dd>{selectedScores.length > 0 ? formatNumber(selectedScore) : '-'}</dd>
            </div>
            <div>
              <dt>เสร็จทั้งหมดภายใน</dt>
              <dd>{formatDate(lastDue)}</dd>
            </div>
          </dl>
          <h4>สาเหตุที่ยืนยัน</h4>
          <ul>
            {flow.causes.map((c) => (
              <li key={c.id}>
                {c.text} — {c.kind ? KIND_LABEL[c.kind] : '-'}
              </li>
            ))}
          </ul>
          <div className="table-wrap">
            <table className="table table-compact">
              <caption className="visually-hidden">มาตรการที่เสนอ</caption>
              <thead>
                <tr>
                  <th scope="col">มาตรการ</th>
                  <th scope="col">ผู้รับผิดชอบ</th>
                  <th scope="col">กำหนดเสร็จ</th>
                  <th scope="col">แก้สาเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {actions.map((a) => (
                  <tr key={a.id}>
                    <td>{a.title || '-'}</td>
                    <td>{a.ownerId ? session.userName(a.ownerId) : '-'}</td>
                    <td>{formatDate(a.dueDate)}</td>
                    <td>{a.causeIds.map((id) => flow.causes.find((c) => c.id === id)?.text ?? id).join(', ') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="check">
            <input
              type="checkbox"
              data-testid="actions-confirm"
              checked={confirm}
              onChange={(e) => {
                setConfirm(e.target.checked);
              }}
            />
            ยืนยันชุดมาตรการตามสรุปข้างต้น
          </label>
        </section>
      </fieldset>
      <StepNav step={8} busy={busy} canEdit={flow.canEdit} onBack={onBack} onPrimary={() => void submit()} />
    </section>
  );
}
