import { useEffect, useRef, useState } from 'react';
import { saveProblems } from '../../../api/flowApi';
import type { FlowProblem } from '../../../api/flowTypes';
import { DraggableColumnTable, type ColumnDef } from '../../../components/DraggableColumnTable';
import { TrashIcon } from '../../../components/TrashIcon';
import { reorderList } from '../../../lib/listUtils';
import { DEFAULT_COLUMNS, hasErrors, MAX_NAME, MAX_TEXT, validateProblems } from '../flowValidation';
import { nextId, StepErrors, StepNav, toNumber, useStepSave, type StepProps } from '../stepKit';
import { useAutoSave } from '../useAutoSave';

/** แถวในฟอร์ม (ตัวเลขเก็บเป็นข้อความเพื่อให้ลบค่าได้ระหว่างพิมพ์). */
interface Row {
  id: string;
  name: string;
  category: string;
  projectCode: string;
  projectId: string;
  description: string;
  frequency: string;
  weight: string;
  metricValue: string;
  sourceFileName: string | null;
  sourceSheetName: string | null;
}

/**
 * จัดรูปแบบทศนิยมให้แสดง 3 ตำแหน่ง (เช่น 2.5 -> "2.500") สำหรับ weight และ metric value.
 */
export function formatDecimal3(raw: number | string | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const text = String(raw).trim();
  if (!text) return '';
  const num = Number(text);
  if (!Number.isFinite(num)) return text;
  return num.toFixed(3);
}

/**
 * ปัดค่าทศนิยมไม่เกิน 3 ตำแหน่งสำหรับส่งบันทึก (null เมื่อว่าง).
 */
function parseOptionalDecimal3(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num)) return Number.NaN;
  return Math.round(num * 1000) / 1000;
}

/**
 * แปลงปัญหาเป็นแถวในฟอร์ม.
 */
function toRow(p: FlowProblem): Row {
  return {
    ...p,
    projectId: p.projectId ?? p.projectCode,
    description: p.description ?? '',
    frequency: String(p.frequency),
    weight: formatDecimal3(p.weight),
    metricValue: formatDecimal3(p.metricValue),
    sourceFileName: p.sourceFileName ?? null,
    sourceSheetName: p.sourceSheetName ?? null,
  };
}

/** ทำรหัสภายในให้ไม่ซ้ำ แม้ทะเบียนต้นทางจะมีรายการซ้ำหรือรหัสยาวเกินข้อกำหนด. */
function uniqueRows(problems: FlowProblem[]): Row[] {
  const used = new Set<string>();
  return problems.map((problem) => {
    const row = toRow(problem);
    if (!row.id.trim() || row.id.length > 50 || used.has(row.id)) {
      row.id = nextId('P-NEW-', [...used]);
    }
    used.add(row.id);
    return row;
  });
}

/** ตรวจสอบให้ columnOrder มีคอลัมน์มาตรฐานครบ และตรึงคอลัมน์ ID ไว้ซ้ายสุดเสมอ. */
function normalizeColumnOrder(saved: readonly string[]): string[] {
  const base = saved.length > 0 ? [...saved] : [...DEFAULT_COLUMNS];
  for (const col of DEFAULT_COLUMNS) {
    if (!base.includes(col)) {
      base.push(col);
    }
  }
  return ['id', ...base.filter((c) => c !== 'id')];
}

/**
 * แปลงแถวในฟอร์มเป็นปัญหา (คงทุกแถวไว้แม้ Problem name จะว่าง เพื่อไม่ให้แถวหายเมื่อเปลี่ยนขั้น).
 */
function toProblem(r: Row): FlowProblem {
  const weightFormatted = formatDecimal3(r.weight);
  const metricParsed = parseOptionalDecimal3(r.metricValue);
  return {
    id: r.id.trim(),
    name: r.name.trim(),
    category: r.category.trim(),
    projectCode: r.projectCode,
    projectId: r.projectId,
    description: r.description.trim() || null,
    frequency: toNumber(r.frequency),
    weight: weightFormatted || r.weight.trim(),
    metricValue: metricParsed,
    sourceFileName: r.sourceFileName,
    sourceSheetName: r.sourceSheetName,
  };
}

const HEADERS: Record<(typeof DEFAULT_COLUMNS)[number], string> = {
  id: 'No.',
  name: 'Problem Name',
  category: 'Category',
  projectCode: 'Project ID',
  description: 'Description',
  frequency: 'Frequency',
  weight: 'Weight',
  metricValue: 'Metric Value',
};

/**
 * ขั้นที่ 2: รวบรวมปัญหา — แสดงลำดับแถว 1, 2, 3..., รองรับสลับลำดับแถว (ขึ้น/ลง),
 * จัดรูปแบบทศนิยม 3 ตำแหน่ง และคอลัมน์ metric value.
 */
export function Step2Problems({ flow, onSaved, onAutoSaved, onBack }: StepProps) {
  const [rows, setRows] = useState<Row[]>(() => uniqueRows(flow.problems));
  const [order, setOrder] = useState<string[]>(() => normalizeColumnOrder(flow.columnOrder));
  const versionRef = useRef(flow.version);
  useEffect(() => {
    versionRef.current = flow.version;
  }, [flow.version]);
  const { busy, errors, run } = useStepSave();
  const allowed = flow.scope.mode === 'PROJECTS' ? flow.scope.projectCodes : null;

  const autoSave = useAutoSave<{ rows: Row[]; order: string[] }>({
    enabled: flow.canEdit,
    debounceMs: 600,
    onSave: async (payload) => {
      const problems = payload.rows.map(toProblem);
      if (hasErrors(validateProblems(problems, allowed))) return;
      const saved = await saveProblems(flow.id, versionRef.current, problems, payload.order);
      versionRef.current = saved.version;
      onAutoSaved?.(saved);
    },
  });

  const update = (i: number, patch: Partial<Row>) => {
    setRows((rs) => {
      const next = rs.map((r, j) => (j === i ? { ...r, ...patch } : r));
      autoSave.scheduleDebounced({ rows: next, order });
      return next;
    });
  };

  const reorderRows = (fromIndex: number, toIndex: number) => {
    setRows((rs) => {
      const next = reorderList(rs, fromIndex, toIndex);
      if (next !== rs) autoSave.saveNow({ rows: next, order });
      return next;
    });
  };

  const handleOrderChange = (nextOrder: string[]) => {
    setOrder(nextOrder);
    autoSave.saveNow({ rows, order: nextOrder });
  };

  const err = (i: number, k: string) => errors[`problems[${String(i)}].${k}`];

  const text = (k: 'name' | 'category' | 'description', i: number, r: Row) => (
    <input
      className="cell-input"
      aria-label={`${HEADERS[k]} แถวที่ ${String(i + 1)}`}
      aria-invalid={err(i, k) ? true : undefined}
      title={err(i, k)}
      data-testid={`p-${k}-${String(i)}`}
      value={r[k]}
      maxLength={k === 'category' ? MAX_NAME : MAX_TEXT}
      onChange={(e) => {
        update(i, { [k]: e.target.value });
      }}
    />
  );

  const num = (k: 'frequency' | 'weight' | 'metricValue', i: number, r: Row) => (
    <input
      className="cell-input num"
      type="number"
      inputMode="decimal"
      min={k === 'weight' ? 1 : k === 'frequency' ? 0 : undefined}
      max={k === 'weight' ? 10 : k === 'frequency' ? 1_000_000 : undefined}
      step={k === 'frequency' ? 1 : 0.001}
      aria-label={`${HEADERS[k]} แถวที่ ${String(i + 1)}`}
      aria-invalid={err(i, k) ? true : undefined}
      title={err(i, k)}
      data-testid={`p-${k}-${String(i)}`}
      value={r[k]}
      onChange={(e) => {
        update(i, { [k]: e.target.value });
      }}
      onBlur={() => {
        if (k === 'weight' || k === 'metricValue') {
          const formatted = formatDecimal3(r[k]);
          if (formatted !== r[k]) {
            update(i, { [k]: formatted });
          }
        }
      }}
    />
  );

  const columns: ColumnDef<Row>[] = [
    {
      key: 'id',
      header: HEADERS.id,
      numeric: true,
      sticky: true,
      render: (_r, i) => (
        <span className="row-no-with-handle">
          {flow.canEdit && (
            <span className="row-drag-handle" title="ลากเพื่อสลับลำดับแถว" aria-hidden="true">
              ⋮⋮
            </span>
          )}
          <span className="num" data-testid={`p-id-${String(i)}`}>
            {i + 1}
          </span>
        </span>
      ),
    },
    {
      key: 'name',
      header: HEADERS.name,
      render: (r, i) => {
        const sourceLabel = r.sourceFileName
          ? `${r.sourceFileName}${r.sourceSheetName ? ` (${r.sourceSheetName})` : ''}`
          : null;
        return (
          <div className="problem-name-cell">
            {text('name', i, r)}
            {sourceLabel ? (
              <span
                className="problem-source-badge problem-source-excel"
                title={`ไฟล์ต้นทาง: ${sourceLabel}`}
                data-testid={`p-source-${String(i)}`}
              >
                {sourceLabel}
              </span>
            ) : (
              <span
                className="problem-source-badge problem-source-manual"
                data-testid={`p-source-${String(i)}`}
              >
                Manual
              </span>
            )}
          </div>
        );
      },
    },
    { key: 'category', header: HEADERS.category, render: (r, i) => text('category', i, r) },
    {
      key: 'projectCode',
      header: HEADERS.projectCode,
      render: (r, i) => (
        <input
          className="cell-input"
          aria-label={`${HEADERS.projectCode} แถวที่ ${String(i + 1)}`}
          value={r.projectId}
          readOnly
        />
      ),
    },
    { key: 'description', header: HEADERS.description, render: (r, i) => text('description', i, r) },
    { key: 'frequency', header: HEADERS.frequency, numeric: true, render: (r, i) => num('frequency', i, r) },
    { key: 'weight', header: HEADERS.weight, numeric: true, render: (r, i) => num('weight', i, r) },
    { key: 'metricValue', header: HEADERS.metricValue, numeric: true, render: (r, i) => num('metricValue', i, r) },
  ];

  const submit = async () => {
    await autoSave.flush();
    // คงทุกแถวไว้เสมอ (ไม่กรองแถวที่ล้าง Problem name ทิ้ง) — การลบแถวทำผ่านปุ่มถังขยะเท่านั้น
    const problems = rows.map(toProblem);
    const validation = validateProblems(problems, allowed);
    const saved = await run(validation, () => saveProblems(flow.id, versionRef.current, problems, order));
    if (saved) {
      versionRef.current = saved.version;
      onSaved(saved, true);
    }
  };

  const handleBack = async () => {
    await autoSave.flush();
    onBack();
  };

  const rowErrors = Object.entries(errors).filter(([k]) => k.startsWith('problems['));

  return (
    <section className="flow-step" aria-labelledby="step2-h" data-testid="step2">
      <h2 id="step2-h">ขั้นตอนที่ 1.1 : รวบรวมปัญหา (List Problems)</h2>
      <p className="hint">
        ระบบดึงปัญหาในขอบเขตมาให้ {flow.problems.length} รายการ แก้ไข ลากแถวขึ้น/ลงเพื่อสลับลำดับ หรือลบได้ · ลากหัวคอลัมน์ (หรือกดปุ่ม ‹ ›) เพื่อสลับลำดับคอลัมน์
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
        <div className="problem-table-container">
          <div className="problem-table-toolbar">
            <strong>ตารางรวบรวมปัญหา</strong>
          </div>
          <DraggableColumnTable
            caption="ตารางรวบรวมปัญหา"
            testId="problem-table"
            rows={rows}
            columns={columns}
            order={order}
            onOrderChange={handleOrderChange}
            rowKey={(r) => r.id}
            emptyText="ไม่มีปัญหาในขอบเขตนี้"
            onRowReorder={flow.canEdit ? reorderRows : undefined}
            rowActions={(_r, i) => (
              <button
                type="button"
                className="btn flow-delete-button"
                aria-label="Delete row"
                title="ลบ"
                data-testid={`p-delete-${String(i)}`}
                onClick={() => {
                  setRows((rs) => {
                    const next = rs.filter((_, j) => j !== i);
                    autoSave.saveNow({ rows: next, order });
                    return next;
                  });
                }}
              >
                <TrashIcon />
              </button>
            )}
          />
        </div>
      </fieldset>
      <StepNav step={2} busy={busy} canEdit={flow.canEdit} onBack={() => { void handleBack(); }} onPrimary={() => { void submit(); }} />
    </section>
  );
}
