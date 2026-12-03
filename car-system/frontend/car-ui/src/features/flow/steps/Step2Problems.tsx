import { useState } from 'react';
import { saveProblems } from '../../../api/flowApi';
import type { FlowProblem } from '../../../api/flowTypes';
import { DraggableColumnTable, type ColumnDef } from '../../../components/DraggableColumnTable';
import { useAsync } from '../../../lib/hooks';
import { DEFAULT_COLUMNS, validateProblems } from '../flowValidation';
import { listProjects, nextId, StepErrors, StepNav, toNumber, useStepSave, type StepProps } from '../stepKit';

/** แถวในฟอร์ม (ตัวเลขเก็บเป็นข้อความเพื่อให้ลบค่าได้ระหว่างพิมพ์). */
interface Row {
  id: string;
  name: string;
  category: string;
  projectCode: string;
  description: string;
  frequency: string;
  weight: string;
}

/**
 * แปลงปัญหาเป็นแถวในฟอร์ม.
 * @param p ปัญหา
 * @returns แถว
 */
function toRow(p: FlowProblem): Row {
  // Step 1: แปลงตัวเลขเป็นข้อความ
  return { ...p, description: p.description ?? '', frequency: String(p.frequency), weight: String(p.weight) };
}

/**
 * แปลงแถวในฟอร์มเป็นปัญหา.
 * @param r แถว
 * @returns ปัญหา
 */
function toProblem(r: Row): FlowProblem {
  // Step 1: ตัดช่องว่างและแปลงตัวเลข
  return {
    id: r.id.trim(),
    name: r.name.trim(),
    category: r.category.trim(),
    projectCode: r.projectCode,
    description: r.description.trim() || null,
    frequency: toNumber(r.frequency),
    weight: toNumber(r.weight),
  };
}

const HEADERS: Record<(typeof DEFAULT_COLUMNS)[number], string> = {
  id: 'รหัส',
  name: 'ชื่อปัญหา',
  category: 'หมวด',
  projectCode: 'โครงการ',
  description: 'รายละเอียด',
  frequency: 'ความถี่',
  weight: 'น้ำหนัก (1–10)',
};

/**
 * ขั้นที่ 2: ตารางปัญหา (แก้ไข/เพิ่ม/ลบได้) ที่ลากสลับคอลัมน์ได้ — ลำดับคอลัมน์ถูกบันทึกกับ CAR.
 * @param props ข้อมูลขั้น
 * @returns JSX
 */
export function Step2Problems({ flow, onSaved, onBack }: StepProps) {
  // Step 1: state
  const [rows, setRows] = useState<Row[]>(() => flow.problems.map(toRow));
  const [order, setOrder] = useState<string[]>(() => (flow.columnOrder.length ? flow.columnOrder : [...DEFAULT_COLUMNS]));
  const projects = useAsync((s) => listProjects(s), []);
  const { busy, errors, run } = useStepSave();
  const allowed = flow.scope.mode === 'PROJECTS' ? flow.scope.projectCodes : null;
  const projectOptions = allowed ?? (projects.data ?? []).map((p) => p.code);
  const update = (i: number, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };
  const err = (i: number, k: string) => errors[`problems[${String(i)}].${k}`];
  // Step 2: ช่องกรอกของแต่ละคอลัมน์
  const text = (k: 'id' | 'name' | 'category' | 'description', i: number, r: Row) => (
    <input
      className="cell-input"
      aria-label={`${HEADERS[k]} แถวที่ ${String(i + 1)}`}
      aria-invalid={err(i, k) ? true : undefined}
      title={err(i, k)}
      data-testid={`p-${k}-${String(i)}`}
      value={r[k]}
      onChange={(e) => {
        update(i, { [k]: e.target.value });
      }}
    />
  );
  const num = (k: 'frequency' | 'weight', i: number, r: Row) => (
    <input
      className="cell-input num"
      type="number"
      inputMode="decimal"
      min={k === 'weight' ? 1 : 0}
      max={k === 'weight' ? 10 : 1_000_000}
      step={k === 'weight' ? 0.5 : 1}
      aria-label={`${HEADERS[k]} แถวที่ ${String(i + 1)}`}
      aria-invalid={err(i, k) ? true : undefined}
      title={err(i, k)}
      data-testid={`p-${k}-${String(i)}`}
      value={r[k]}
      onChange={(e) => {
        update(i, { [k]: e.target.value });
      }}
    />
  );
  const columns: ColumnDef<Row>[] = [
    { key: 'id', header: HEADERS.id, render: (r, i) => text('id', i, r) },
    { key: 'name', header: HEADERS.name, render: (r, i) => text('name', i, r) },
    { key: 'category', header: HEADERS.category, render: (r, i) => text('category', i, r) },
    {
      key: 'projectCode',
      header: HEADERS.projectCode,
      render: (r, i) => (
        <select
          className="cell-input"
          aria-label={`โครงการ แถวที่ ${String(i + 1)}`}
          aria-invalid={err(i, 'projectCode') ? true : undefined}
          title={err(i, 'projectCode')}
          value={r.projectCode}
          onChange={(e) => {
            update(i, { projectCode: e.target.value });
          }}
        >
          <option value="">—</option>
          {projectOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      ),
    },
    { key: 'description', header: HEADERS.description, render: (r, i) => text('description', i, r) },
    { key: 'frequency', header: HEADERS.frequency, numeric: true, render: (r, i) => num('frequency', i, r) },
    { key: 'weight', header: HEADERS.weight, numeric: true, render: (r, i) => num('weight', i, r) },
  ];
  // Step 3: เพิ่ม/ลบแถว และบันทึก
  const addRow = () => {
    setRows((rs) => [
      ...rs,
      { id: nextId('P-NEW-', rs.map((r) => r.id)), name: '', category: '', projectCode: projectOptions.length === 1 ? (projectOptions[0] ?? '') : '', description: '', frequency: '1', weight: '1' },
    ]);
  };
  const submit = async () => {
    const problems = rows.map(toProblem);
    const saved = await run(validateProblems(problems, allowed), () => saveProblems(flow.id, flow.version, problems, order));
    if (saved) onSaved(saved, true);
  };
  const rowErrors = Object.entries(errors).filter(([k]) => k.startsWith('problems['));
  // Step 4: render
  return (
    <section className="flow-step" aria-labelledby="step2-h" data-testid="step2">
      <h2 id="step2-h">ขั้นที่ 2: ตารางปัญหา</h2>
      <p className="hint">
        ระบบดึงปัญหาในขอบเขตมาให้ {flow.problems.length} รายการ แก้ไข เพิ่ม หรือลบได้ · ลากหัวคอลัมน์ (หรือกดปุ่ม ‹ ›) เพื่อสลับลำดับคอลัมน์
      </p>
      <StepErrors errors={errors} keys={['problems', 'columnOrder', 'step']} />
      {rowErrors.length > 0 && (
        <div className="banner banner-danger" role="alert">
          <ul className="inline-list">
            {rowErrors.slice(0, 8).map(([k, m]) => (
              <li key={k}>
                แถวที่ {Number(/\[(\d+)\]/.exec(k)?.[1] ?? 0) + 1}: {m}
              </li>
            ))}
          </ul>
        </div>
      )}
      <fieldset disabled={!flow.canEdit} className="stack">
        <DraggableColumnTable
          caption="ตารางปัญหา"
          testId="problem-table"
          rows={rows}
          columns={columns}
          order={order}
          onOrderChange={setOrder}
          rowKey={(_, i) => String(i)}
          emptyText="ไม่มีปัญหาในขอบเขตนี้ — กด “เพิ่มปัญหา”"
          rowActions={(r, i) => (
            <button
              type="button"
              className="btn btn-link"
              aria-label={`ลบปัญหา ${r.name || r.id}`}
              onClick={() => {
                setRows((rs) => rs.filter((_, j) => j !== i));
              }}
            >
              ลบ
            </button>
          )}
        />
        <div className="button-row">
          <button type="button" className="btn" onClick={addRow} data-testid="add-problem">
            + เพิ่มปัญหา
          </button>
        </div>
      </fieldset>
      <StepNav step={2} busy={busy} canEdit={flow.canEdit} onBack={onBack} onPrimary={() => void submit()} />
    </section>
  );
}
