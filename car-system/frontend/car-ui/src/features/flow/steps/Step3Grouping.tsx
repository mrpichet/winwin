import { useState } from 'react';
import { saveGroups, suggestGroups } from '../../../api/flowApi';
import type { FlowProblem, ProblemGroup } from '../../../api/flowTypes';
import { validateGroups } from '../flowValidation';
import { nextId, StepErrors, StepNav, useStepSave, type StepProps } from '../stepKit';

const NEW_GROUP = '__new__';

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
 * ขั้นที่ 3: จัดกลุ่มปัญหา — ระบบเสนอ ผู้ใช้ยืนยัน/แก้ไข, จัดทีละรายการหรือเลือกทั้งหมด, ตั้งชื่อหมวด และระบบคำนวณความถี่.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step3Grouping({ flow, onSaved, onBack }: StepProps) {
  // Step 1: state
  const [groups, setGroups] = useState<ProblemGroup[]>(flow.groups);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<string>(NEW_GROUP);
  const [suggesting, setSuggesting] = useState(false);
  const { busy, errors, run } = useStepSave();
  const problems = flow.problems;
  const assigned = new Set(groups.flatMap((g) => g.problemIds));
  const unassigned = problems.filter((p) => !assigned.has(p.id));
  const allSelected = unassigned.length > 0 && unassigned.every((p) => selected.has(p.id));
  // Step 2: การกระทำ
  const suggest = async () => {
    setSuggesting(true);
    const proposal = await run({}, () => suggestGroups(flow.id));
    setSuggesting(false);
    if (proposal) {
      setGroups(proposal);
      setSelected(new Set());
    }
  };
  const move = (ids: string[], targetId: string) => {
    // Step 2.1: ปลายทาง "กลุ่มใหม่" → สร้างกลุ่มใหม่ชื่อเริ่มต้นจากหมวดของปัญหาแรก
    let gs = groups;
    let tid = targetId;
    if (targetId === NEW_GROUP) {
      tid = nextId('g-user-', gs.map((g) => g.id));
      const first = problems.find((p) => p.id === ids[0]);
      let name = first?.category.trim() || `หมวดใหม่ ${String(gs.length + 1)}`;
      if (gs.some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) name = `${name} (${String(gs.length + 1)})`;
      gs = [...gs, { id: tid, name, problemIds: [], origin: 'USER' }];
    }
    setGroups(assignProblems(gs, ids, tid));
    setSelected((s) => new Set([...s].filter((id) => !ids.includes(id))));
  };
  const rename = (id: string, name: string) => {
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, name, origin: 'USER' } : g)));
  };
  const removeGroup = (id: string) => {
    setGroups((gs) => gs.filter((g) => g.id !== id));
  };
  const submit = async () => {
    const body = groups.map((g) => ({ ...g, name: g.name.trim() }));
    const saved = await run(validateGroups(body, problems), () => saveGroups(flow.id, flow.version, body));
    if (saved) onSaved(saved, true);
  };
  const name = (id: string) => problems.find((p) => p.id === id)?.name ?? id;
  // Step 3: render
  return (
    <section className="flow-step" aria-labelledby="step3-h" data-testid="step3">
      <h2 id="step3-h">ขั้นที่ 3: จัดกลุ่มปัญหา</h2>
      <p className="hint">
        กด “ให้ระบบเสนอ” เพื่อจัดกลุ่มตามหมวดและความคล้ายของชื่อ แล้วยืนยันหรือแก้ไข · ความถี่ของหมวดคำนวณจากผลรวมของปัญหาในกลุ่ม
      </p>
      <StepErrors errors={errors} keys={['groups', 'step']} />
      <fieldset disabled={!flow.canEdit} className="stack">
        <div className="button-row">
          <button type="button" className="btn" data-testid="suggest-groups" disabled={suggesting} onClick={() => void suggest()}>
            {suggesting ? 'กำลังเสนอ…' : 'ให้ระบบเสนอการจัดกลุ่ม'}
          </button>
        </div>

        <div className="subcard unassigned-panel" data-testid="unassigned">
          <h3>ยังไม่ได้จัดกลุ่ม ({unassigned.length})</h3>
          {unassigned.length === 0 ? (
            <p className="muted">จัดกลุ่มครบทุกปัญหาแล้ว</p>
          ) : (
            <>
              <div className="unassigned-table-wrap">
                <table className="table unassigned-table" data-testid="unassigned-table">
                  <caption className="visually-hidden">ปัญหาที่ยังไม่ได้จัดกลุ่ม</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="unassigned-select-cell">
                        <input
                          type="checkbox"
                          aria-label="เลือกปัญหาที่ยังไม่ได้จัดกลุ่มทั้งหมด"
                          data-testid="select-all"
                          checked={allSelected}
                          onChange={() => {
                            setSelected(allSelected ? new Set() : new Set(unassigned.map((p) => p.id)));
                          }}
                        />
                      </th>
                      <th scope="col">id</th>
                      <th scope="col">Problem name</th>
                      <th scope="col">category</th>
                      <th scope="col">project id</th>
                      <th scope="col">frequency</th>
                      <th scope="col">ย้ายไปกลุ่ม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unassigned.map((p) => (
                      <tr key={p.id}>
                        <td className="unassigned-select-cell">
                          <input
                            type="checkbox"
                            aria-label={`เลือก ${p.name}`}
                            data-testid={`pick-${p.id}`}
                            checked={selected.has(p.id)}
                            onChange={() => {
                              setSelected((s) => {
                                const n = new Set(s);
                                if (n.has(p.id)) n.delete(p.id);
                                else n.add(p.id);
                                return n;
                              });
                            }}
                          />
                        </td>
                        <td>{p.id}</td>
                        <td>{p.name}</td>
                        <td>{p.category || '—'}</td>
                        <td>{p.projectId || p.projectCode}</td>
                        <td className="num">{p.frequency}</td>
                        <td>
                          <select
                            aria-label={`ย้าย ${p.name} ไปกลุ่ม`}
                            data-testid={`assign-${p.id}`}
                            value=""
                            onChange={(e) => {
                              if (e.target.value) move([p.id], e.target.value);
                            }}
                          >
                            <option value="">เลือกกลุ่ม…</option>
                            {groups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name || '(ไม่มีชื่อ)'}
                              </option>
                            ))}
                            <option value={NEW_GROUP}>+ กลุ่มใหม่</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="button-row">
                <label>
                  <span className="visually-hidden">กลุ่มปลายทางของรายการที่เลือก</span>
                  <select
                    data-testid="bulk-target"
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                    }}
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name || '(ไม่มีชื่อ)'}
                      </option>
                    ))}
                    <option value={NEW_GROUP}>+ กลุ่มใหม่</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="btn"
                  data-testid="bulk-assign"
                  disabled={selected.size === 0}
                  onClick={() => {
                    move([...selected], target);
                  }}
                >
                  ย้ายที่เลือก ({selected.size}) ไปกลุ่ม
                </button>
              </div>
            </>
          )}
        </div>

        <div className="group-board" data-testid="group-board">
          {groups.map((g, gi) => (
            <div key={g.id} className="group-card" data-testid={`group-${g.id}`}>
              <label className="field">
                <span>
                  ชื่อหมวด <span className="pill">{g.origin === 'SYSTEM' ? 'ระบบเสนอ' : 'ผู้ใช้'}</span>
                </span>
                <input
                  data-testid={`group-name-${String(gi)}`}
                  value={g.name}
                  maxLength={200}
                  aria-invalid={errors[`groups[${String(gi)}].name`] ? true : undefined}
                  onChange={(e) => {
                    rename(g.id, e.target.value);
                  }}
                />
                {errors[`groups[${String(gi)}].name`] && <small className="error-text">{errors[`groups[${String(gi)}].name`]}</small>}
              </label>
              <p className="muted" data-testid={`group-freq-${String(gi)}`}>
                {g.problemIds.length} ปัญหา · ความถี่รวม <strong>{groupFrequency(g, problems)}</strong>
              </p>
              {errors[`groups[${String(gi)}].problemIds`] && <small className="error-text">{errors[`groups[${String(gi)}].problemIds`]}</small>}
              <ul>
                {g.problemIds.map((pid) => (
                  <li key={pid}>
                    <span>{name(pid)}</span>
                    <button
                      type="button"
                      className="btn btn-link"
                      aria-label={`นำ ${name(pid)} ออกจากกลุ่ม ${g.name}`}
                      onClick={() => {
                        setGroups((gs) => assignProblems(gs, [pid], null));
                      }}
                    >
                      นำออก
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-link" onClick={() => { removeGroup(g.id); }} aria-label={`ลบกลุ่ม ${g.name}`}>
                ลบกลุ่ม (ปัญหากลับไปยังไม่จัดกลุ่ม)
              </button>
            </div>
          ))}
        </div>
      </fieldset>
      <StepNav step={3} busy={busy} canEdit={flow.canEdit} onBack={onBack} primaryLabel="ยืนยันกลุ่มและไปขั้นถัดไป" onPrimary={() => void submit()} />
    </section>
  );
}
