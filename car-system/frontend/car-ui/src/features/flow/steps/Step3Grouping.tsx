import { useState, type DragEvent } from 'react';
import { saveGroups, suggestGroups } from '../../../api/flowApi';
import type { FlowProblem, ProblemGroup } from '../../../api/flowTypes';
import { validateGroups } from '../flowValidation';
import { nextId, StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

const NEW_GROUP = '__new__';
const UNASSIGNED_TARGET = '__unassigned__';

/**
 * ย้ายปัญหาไปกลุ่มปลายทาง (นำออกจากกลุ่มเดิมทุกกลุ่มก่อน) — กลุ่มที่ถูกแก้ไขกลายเป็นของผู้ใช้
 * และเมื่อย้ายเข้ากลุ่มปลายทาง กลุ่มที่ว่างจะถูกตัดออก.
 * @param groups กลุ่มเดิม
 * @param problemIds ปัญหาที่ย้าย
 * @param targetId กลุ่มปลายทาง (null = นำออกเป็น "ยังไม่จัดกลุ่ม")
 * @returns กลุ่มใหม่
 */
export function assignProblems(groups: ProblemGroup[], problemIds: string[], targetId: string | null): ProblemGroup[] {
  // Step 1: นำออกจากทุกกลุ่ม
  const moving = new Set(problemIds);
  const next = groups.map((g) => {
    const kept = g.problemIds.filter((p) => !moving.has(p));
    const added = g.id === targetId ? [...kept, ...problemIds] : kept;
    const changed = added.length !== g.problemIds.length || g.id === targetId;
    // Step 2: เพิ่มเข้ากลุ่มปลายทาง และเปลี่ยน origin เป็น USER เมื่อมีการแก้ไข
    return changed ? { ...g, problemIds: added, origin: 'USER' as const } : g;
  });
  // Step 3: ย้ายเข้ากลุ่มปลายทางแล้ว → ตัดกลุ่มที่ว่างทิ้ง (การ "นำออก" เก็บกลุ่มไว้ให้จัดใหม่ได้)
  return targetId === null ? next : next.filter((g) => g.problemIds.length > 0);
}

/**
 * ความถี่รวมของกลุ่ม (ระบบคำนวณจากปัญหาในกลุ่ม).
 * @param group กลุ่ม
 * @param problems ปัญหาทั้งหมด
 * @returns ความถี่รวม
 */
export function groupFrequency(group: ProblemGroup, problems: FlowProblem[]): number {
  // Step 1: รวมความถี่ของสมาชิก
  return group.problemIds.reduce((s, id) => s + (problems.find((p) => p.id === id)?.frequency ?? 0), 0);
}

/**
 * ขั้นที่ 3: จัดกลุ่มปัญหา — Toolbar สรุปสถานะ, Unassigned แบบปรับขนาดอัตโนมัติ และการ์ดกลุ่มแบบ Drag & Drop.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step3Grouping({ flow, onSaved, onBack }: StepProps) {
  const [groups, setGroups] = useState<ProblemGroup[]>(flow.groups);
  const [suggesting, setSuggesting] = useState(false);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [draggingProblemId, setDraggingProblemId] = useState<string | null>(null);
  const { busy, errors, run } = useStepSave();

  const problems = flow.problems;
  const problemById = new Map(problems.map((p) => [p.id, p]));
  const assigned = new Set(groups.flatMap((g) => g.problemIds));
  const unassigned = problems.filter((p) => !assigned.has(p.id));

  const suggest = async () => {
    setSuggesting(true);
    const proposal = await run({}, () => suggestGroups(flow.id));
    setSuggesting(false);
    if (proposal) {
      setGroups(proposal);
    }
  };

  const createEmptyGroup = () => {
    const id = nextId('g-user-', groups.map((g) => g.id));
    let baseName = `หมวดใหม่ ${String(groups.length + 1)}`;
    if (groups.some((g) => g.name.trim().toLowerCase() === baseName.toLowerCase())) {
      baseName = `${baseName} (${String(groups.length + 2)})`;
    }
    setGroups((gs) => [...gs, { id, name: baseName, problemIds: [], origin: 'USER' }]);
  };

  const move = (ids: string[], targetId: string) => {
    let gs = groups;
    let tid = targetId;
    if (targetId === NEW_GROUP) {
      tid = nextId('g-user-', gs.map((g) => g.id));
      const first = problemById.get(ids[0] ?? '');
      let name = first?.category.trim() || `หมวดใหม่ ${String(gs.length + 1)}`;
      if (gs.some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) {
        name = `${name} (${String(gs.length + 1)})`;
      }
      gs = [...gs, { id: tid, name, problemIds: [], origin: 'USER' }];
    }
    setGroups(assignProblems(gs, ids, tid));
  };

  const rename = (id: string, name: string) => {
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, name, origin: 'USER' } : g)));
  };

  const removeGroup = (id: string) => {
    setGroups((gs) => gs.filter((g) => g.id !== id));
  };

  const handleDragStart = (event: DragEvent<HTMLElement>, problemId: string) => {
    if (!flow.canEdit) return;
    event.dataTransfer.setData('text/plain', problemId);
    event.dataTransfer.effectAllowed = 'move';
    setDraggingProblemId(problemId);
  };

  const handleDragEnd = () => {
    setDraggingProblemId(null);
    setDragOverId(null);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>, targetId: string) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverId !== targetId) setDragOverId(targetId);
  };

  const handleDropOnGroup = (event: DragEvent<HTMLElement>, groupId: string) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    const pid = event.dataTransfer.getData('text/plain') || draggingProblemId;
    setDragOverId(null);
    setDraggingProblemId(null);
    if (pid && problemById.has(pid)) {
      setGroups((gs) => assignProblems(gs, [pid], groupId));
    }
  };

  const handleDropOnUnassigned = (event: DragEvent<HTMLElement>) => {
    if (!flow.canEdit) return;
    event.preventDefault();
    const pid = event.dataTransfer.getData('text/plain') || draggingProblemId;
    setDragOverId(null);
    setDraggingProblemId(null);
    if (pid && problemById.has(pid)) {
      setGroups((gs) => assignProblems(gs, [pid], null));
    }
  };

  const submit = async () => {
    const body = groups.map((g) => ({ ...g, name: g.name.trim() }));
    const saved = await run(validateGroups(body, problems), () => saveGroups(flow.id, flow.version, body));
    if (saved) onSaved(saved, true);
  };

  const problemName = (id: string) => problemById.get(id)?.name ?? id;

  return (
    <section className="flow-step" aria-labelledby="step3-h" data-testid="step3">
      <div className="section-head">
        <div>
          <h2 id="step3-h">ขั้นที่ 3: จัดกลุ่มปัญหา</h2>
          <p className="hint">
            ลากปัญหาไปวางระหว่างหมวด หรือใช้ปุ่ม “ให้ระบบเสนอการจัดกลุ่ม” แล้วปรับแก้ตามต้องการ · ความถี่ของหมวดคำนวณจากผลรวมของปัญหาในกลุ่ม
          </p>
        </div>
      </div>

      <StepErrors errors={errors} keys={['groups', 'step']} />

      <fieldset disabled={!flow.canEdit} className="stack grouping-fieldset">
        {/* 1. Header Toolbar & Status Summary */}
        <div className="grouping-toolbar" data-testid="grouping-toolbar">
          <div className="grouping-metrics" aria-label="สรุปสถานะการจัดกลุ่ม">
            <span className="grouping-metric-pill" data-testid="metric-total-problems">
              ทั้งหมด <strong>{problems.length}</strong> ปัญหา
            </span>
            <span className="grouping-metric-pill" data-testid="metric-total-groups">
              จัดกลุ่มแล้ว <strong>{groups.length}</strong> หมวด
            </span>
            <span
              className={`grouping-metric-pill ${unassigned.length === 0 ? 'grouping-metric-done' : 'grouping-metric-warn'}`}
              data-testid="metric-unassigned"
            >
              ยังไม่ได้จัดกลุ่ม <strong>{unassigned.length}</strong>
            </span>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="btn btn-secondary"
              data-testid="suggest-groups"
              disabled={suggesting}
              onClick={() => { void suggest(); }}
            >
              {suggesting ? 'กำลังเสนอ…' : 'ให้ระบบเสนอการจัดกลุ่ม'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              data-testid="add-group"
              onClick={createEmptyGroup}
            >
              + สร้างหมวดใหม่
            </button>
          </div>
        </div>

        {/* 2. Adaptive & Compact Unassigned Section */}
        {unassigned.length === 0 ? (
          <div
            className={`grouping-complete-banner${dragOverId === UNASSIGNED_TARGET ? ' grouping-drop-active' : ''}`}
            data-testid="unassigned"
            onDragOver={(e) => { handleDragOver(e, UNASSIGNED_TARGET); }}
            onDragLeave={() => { setDragOverId((curr) => (curr === UNASSIGNED_TARGET ? null : curr)); }}
            onDrop={handleDropOnUnassigned}
          >
            <span aria-hidden="true">✓</span>
            <span>
              {dragOverId === UNASSIGNED_TARGET
                ? 'วางที่นี่เพื่อนำปัญหากลับไปไว้ในยังไม่ได้จัดกลุ่ม'
                : 'จัดกลุ่มครบทุกปัญหาแล้ว'}
            </span>
          </div>
        ) : (
          <div
            className={`unassigned-tray${dragOverId === UNASSIGNED_TARGET ? ' grouping-drop-active' : ''}`}
            data-testid="unassigned"
            onDragOver={(e) => { handleDragOver(e, UNASSIGNED_TARGET); }}
            onDragLeave={() => { setDragOverId((curr) => (curr === UNASSIGNED_TARGET ? null : curr)); }}
            onDrop={handleDropOnUnassigned}
          >
            <div className="unassigned-tray-head">
              <h3>ยังไม่ได้จัดกลุ่ม ({unassigned.length})</h3>
              <span className="muted">ลากไปวางบนการ์ดหมวดด้านล่าง หรือเลือกหมวดจากรายการ</span>
            </div>
            <div className="unassigned-chip-list">
              {unassigned.map((p) => (
                <div
                  key={p.id}
                  className="unassigned-chip"
                  draggable={flow.canEdit}
                  data-testid={`unassigned-chip-${p.id}`}
                  onDragStart={(e) => { handleDragStart(e, p.id); }}
                  onDragEnd={handleDragEnd}
                >
                  <div className="unassigned-chip-info">
                    <span className="unassigned-chip-name">{p.name}</span>
                    <span className="unassigned-chip-meta">
                      {p.category || 'ไม่ระบุหมวด'} · {p.projectId || p.projectCode} · ความถี่ {p.frequency}
                    </span>
                  </div>
                  <select
                    className="unassigned-chip-select"
                    aria-label={`ย้าย ${p.name} ไปกลุ่ม`}
                    data-testid={`assign-${p.id}`}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) move([p.id], e.target.value);
                    }}
                  >
                    <option value="">ย้ายไปหมวด…</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name || '(ไม่มีชื่อ)'}
                      </option>
                    ))}
                    <option value={NEW_GROUP}>+ สร้างหมวดใหม่</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. Balanced Group Cards Grid */}
        <div className="group-board" data-testid="group-board">
          {groups.map((g, gi) => {
            const isDropTarget = dragOverId === g.id;
            const nameError = errors[`groups[${String(gi)}].name`];
            const itemsError = errors[`groups[${String(gi)}].problemIds`];
            return (
              <article
                key={g.id}
                className={`group-card${isDropTarget ? ' grouping-drop-active' : ''}`}
                data-testid={`group-${g.id}`}
                onDragOver={(e) => { handleDragOver(e, g.id); }}
                onDragLeave={() => { setDragOverId((curr) => (curr === g.id ? null : curr)); }}
                onDrop={(e) => { handleDropOnGroup(e, g.id); }}
              >
                <header className="group-card-head">
                  <div className="group-card-title-row">
                    <input
                      className="group-card-title-input"
                      aria-label={`ชื่อหมวด ${String(gi + 1)}`}
                      data-testid={`group-name-${String(gi)}`}
                      value={g.name}
                      placeholder="ระบุชื่อหมวด…"
                      maxLength={200}
                      aria-invalid={nameError ? true : undefined}
                      onChange={(e) => {
                        rename(g.id, e.target.value);
                      }}
                    />
                    <button
                      type="button"
                      className="group-delete-icon"
                      data-testid={`remove-group-${g.id}`}
                      aria-label={`ลบกลุ่ม ${g.name}`}
                      title="ลบกลุ่มและนำปัญหากลับไปยังยังไม่ได้จัดกลุ่ม"
                      onClick={() => {
                        removeGroup(g.id);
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
                  </div>
                  {nameError && <small className="error-text">{nameError}</small>}

                  <div className="group-card-meta" data-testid={`group-freq-${String(gi)}`}>
                    <span className="group-meta-badge">{g.problemIds.length} ปัญหา</span>
                    <span className="group-meta-badge">
                      ความถี่รวม <strong>{groupFrequency(g, problems)}</strong>
                    </span>
                  </div>
                  {itemsError && <small className="error-text">{itemsError}</small>}
                </header>

                <ul className="group-items" aria-label={`รายการปัญหาในหมวด ${g.name}`}>
                  {g.problemIds.length === 0 ? (
                    <li className="group-items-empty">ลากปัญหามาวางในหมวดนี้</li>
                  ) : (
                    g.problemIds.map((pid) => {
                      const prob = problemById.get(pid);
                      return (
                        <li
                          key={pid}
                          className="group-item-pill"
                          draggable={flow.canEdit}
                          data-testid={`group-item-${pid}`}
                          onDragStart={(e) => { handleDragStart(e, pid); }}
                          onDragEnd={handleDragEnd}
                        >
                          <div className="group-item-content">
                            <span className="group-item-name">{problemName(pid)}</span>
                            {prob && <span className="group-item-freq">ความถี่ {prob.frequency}</span>}
                          </div>
                          <button
                            type="button"
                            className="group-item-remove"
                            data-testid={`remove-item-${pid}`}
                            aria-label={`นำ ${problemName(pid)} ออกจากกลุ่ม ${g.name}`}
                            title="นำออกจากกลุ่ม"
                            onClick={() => {
                              setGroups((gs) => assignProblems(gs, [pid], null));
                            }}
                          >
                            ×
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </article>
            );
          })}
        </div>
      </fieldset>

      <StepNav
        step={3}
        busy={busy}
        canEdit={flow.canEdit}
        onBack={onBack}
        primaryLabel="ยืนยันกลุ่มและไปขั้นถัดไป"
        onPrimary={() => { void submit(); }}
      />
    </section>
  );
}
