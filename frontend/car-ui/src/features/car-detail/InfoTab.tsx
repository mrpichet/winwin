import { useState } from 'react';
import { carApi, type UpdateCarInput } from '../../api/endpoints';
import type { CarLevel, EvidenceInput, Metric, Priority } from '../../api/types';
import { useSession } from '../../app/session';
import { ActionButton } from '../../components/ActionButton';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { SafeLink } from '../../components/SafeLink';
import { formatDateTime } from '../../lib/date';
import { formatNumber } from '../../lib/format';
import { LEVEL_LABEL, PRIORITY_LABEL } from '../../lib/labels';
import { readOnlyReason, useCar } from './context';
import { EMPTY_EVIDENCE, EvidenceFields } from './EvidenceFields';

/** ฟอร์มตัวชี้วัด (เก็บเป็นสตริงเพื่อให้ช่องว่างได้). */
interface MetricForm {
  id: string | null;
  name: string;
  definition: string;
  unit: string;
  baseline: string;
  target: string;
  usl: string;
  lsl: string;
  ppbRef: string;
  adjustmentNote: string;
  dataSource: string;
}

const EMPTY_METRIC: MetricForm = {
  id: null,
  name: '',
  definition: '',
  unit: '',
  baseline: '',
  target: '',
  usl: '',
  lsl: '',
  ppbRef: '',
  adjustmentNote: '',
  dataSource: '',
};

/**
 * แปลงสตริงเป็นตัวเลขหรือ null.
 * @param v ข้อความ
 * @returns ตัวเลข หรือ null เมื่อว่าง
 */
function numOrNull(v: string): number | null {
  // Step 1: ว่าง = null
  return v.trim() === '' ? null : Number(v);
}

/**
 * แปลงตัวชี้วัดเป็นฟอร์ม.
 * @param m ตัวชี้วัด
 * @returns ฟอร์ม
 */
function toMetricForm(m: Metric): MetricForm {
  // Step 1: แปลงตัวเลขเป็นสตริง
  const s = (n: number | null) => (n === null ? '' : String(n));
  return {
    id: m.id,
    name: m.name,
    definition: m.definition ?? '',
    unit: m.unit ?? '',
    baseline: s(m.baseline),
    target: s(m.target),
    usl: s(m.usl),
    lsl: s(m.lsl),
    ppbRef: m.ppbRef ?? '',
    adjustmentNote: m.adjustmentNote ?? '',
    dataSource: m.dataSource ?? '',
  };
}

/**
 * แท็บข้อมูลทั่วไป: แก้ไขข้อมูล CAR, หลักฐาน และตัวชี้วัด (USL/LSL อ้างอิง PPB ได้).
 * @returns JSX
 */
export function InfoTab() {
  // Step 1: ข้อมูลพื้นฐาน
  const { detail, run, busy, settings } = useCar();
  const { users, yearFormat, userName } = useSession();
  const car = detail.car;
  const ro = readOnlyReason(detail);
  const [form, setForm] = useState<Omit<UpdateCarInput, 'version'>>({
    carLevel: car.carLevel,
    projectCode: car.projectCode,
    carName: car.carName,
    carOwnerId: car.carOwnerId,
    team: car.team,
    process: car.process,
    priority: car.priority,
    carCode: car.carCode,
    priorityScore: car.priorityScore,
    relatedCarIds: car.relatedCarIds,
    recurring: car.recurring,
    followUpDays: car.followUpDays,
  });
  const [evidence, setEvidence] = useState<EvidenceInput | null>(null);
  const [metric, setMetric] = useState<MetricForm | null>(null);
  const [removing, setRemoving] = useState<{ kind: 'evidence' | 'metric'; id: string; title: string } | null>(null);
  /**
   * อัปเดตค่าในฟอร์ม.
   * @param patch ค่าที่เปลี่ยน
   */
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
  };
  // Step 2: บันทึกตัวชี้วัด
  const saveMetric = async () => {
    if (!metric) return;
    const ok = await run(
      (version) =>
        carApi.saveMetric(car.id, metric.id, {
          version,
          name: metric.name,
          definition: metric.definition,
          unit: metric.unit,
          baseline: numOrNull(metric.baseline),
          target: numOrNull(metric.target),
          usl: numOrNull(metric.usl),
          lsl: numOrNull(metric.lsl),
          ppbRef: metric.ppbRef,
          adjustmentNote: metric.adjustmentNote,
          dataSource: metric.dataSource,
        }),
      'บันทึกตัวชี้วัดแล้ว',
    );
    if (ok) setMetric(null);
  };
  const projects = settings?.projects.filter((p) => p.active) ?? [];
  // Step 3: render
  return (
    <div className="stack">
      <section className="card">
        <h2>ข้อมูลทั่วไป</h2>
        <div className="form-grid">
          <FormField label="ชื่อ CAR" required>
            <input value={form.carName} maxLength={200} onChange={(e) => { set({ carName: e.target.value }); }} />
          </FormField>
          <FormField label="รหัส CAR">
            <input value={form.carCode ?? ''} maxLength={50} onChange={(e) => { set({ carCode: e.target.value }); }} />
          </FormField>
          <FormField label="CAR Level">
            <select value={form.carLevel ?? ''} onChange={(e) => { set({ carLevel: (e.target.value || null) as CarLevel | null }); }}>
              <option value="">— เลือก —</option>
              {(Object.keys(LEVEL_LABEL) as CarLevel[]).map((k) => (
                <option key={k} value={k}>
                  {LEVEL_LABEL[k]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="โครงการ" hint="จำเป็นเมื่อเป็น CAR ระดับโครงการ">
            <select value={form.projectCode ?? ''} onChange={(e) => { set({ projectCode: e.target.value || null }); }}>
              <option value="">— ไม่ระบุ —</option>
              {projects.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="เจ้าของ CAR">
            <select value={form.carOwnerId ?? ''} onChange={(e) => { set({ carOwnerId: e.target.value || null }); }}>
              <option value="">— ไม่ระบุ —</option>
              {users.filter((u) => u.active).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="ความสำคัญ">
            <select value={form.priority} onChange={(e) => { set({ priority: e.target.value as Priority }); }}>
              {(Object.keys(PRIORITY_LABEL) as Priority[]).map((k) => (
                <option key={k} value={k}>
                  {PRIORITY_LABEL[k]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="ทีม">
            <select value={form.team ?? ''} onChange={(e) => { set({ team: e.target.value || null }); }}>
              <option value="">— ไม่ระบุ —</option>
              {(settings?.teams ?? []).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </FormField>
          <FormField label="กระบวนการ">
            <select value={form.process ?? ''} onChange={(e) => { set({ process: e.target.value || null }); }}>
              <option value="">— ไม่ระบุ —</option>
              {(settings?.processes ?? []).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </FormField>
          <FormField label="ติดตามการเกิดซ้ำ (วัน หลังปิด)">
            <input
              type="number"
              min={1}
              max={3650}
              value={form.followUpDays ?? ''}
              onChange={(e) => { set({ followUpDays: numOrNull(e.target.value) }); }}
            />
          </FormField>
          <label className="check">
            <input type="checkbox" checked={form.recurring} onChange={(e) => { set({ recurring: e.target.checked }); }} />
            เป็นปัญหาที่เกิดซ้ำ
          </label>
        </div>
        <p className="muted">
          สร้างเมื่อ {formatDateTime(car.createdAt, yearFormat)} โดย {userName(car.reporterId)}
          {car.updatedAt ? ` · แก้ไขล่าสุด ${formatDateTime(car.updatedAt, yearFormat)}` : ''}
        </p>
        <div className="form-actions">
          <ActionButton
            blockers={ro}
            busy={busy}
            onClick={() => {
              void run((version) => carApi.update(car.id, { ...form, version }), 'บันทึกข้อมูลทั่วไปแล้ว');
            }}
          >
            บันทึกข้อมูลทั่วไป
          </ActionButton>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>หลักฐานของ CAR</h2>
          <ActionButton blockers={ro} showReasons={false} onClick={() => { setEvidence(EMPTY_EVIDENCE); }}>
            + เพิ่มหลักฐาน
          </ActionButton>
        </div>
        {car.evidence.length === 0 ? (
          <p className="muted">ยังไม่มีหลักฐาน (ต้องมีอย่างน้อย 1 รายการก่อนส่ง CAR)</p>
        ) : (
          <ul className="evidence-list">
            {car.evidence.map((ev) => (
              <li key={ev.id}>
                <strong>{ev.url ? <SafeLink href={ev.url}>{ev.title}</SafeLink> : ev.title}</strong>
                {ev.description && <span> — {ev.description}</span>}
                <span className="muted">
                  {' '}
                  ({userName(ev.addedBy)}, {formatDateTime(ev.addedAt, yearFormat)})
                </span>{' '}
                <ActionButton tone="danger" blockers={ro} showReasons={false} onClick={() => { setRemoving({ kind: 'evidence', id: ev.id, title: ev.title }); }}>
                  ลบ
                </ActionButton>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <h2>ตัวชี้วัด (Metrics)</h2>
          <ActionButton blockers={ro} showReasons={false} onClick={() => { setMetric(EMPTY_METRIC); }}>
            + เพิ่มตัวชี้วัด
          </ActionButton>
        </div>
        {car.metrics.length === 0 ? (
          <p className="muted">ยังไม่มีตัวชี้วัด</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">ชื่อ</th>
                  <th scope="col">หน่วย</th>
                  <th scope="col">Baseline</th>
                  <th scope="col">เป้าหมาย</th>
                  <th scope="col">LSL</th>
                  <th scope="col">USL</th>
                  <th scope="col">อ้างอิง PPB</th>
                  <th scope="col">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {car.metrics.map((m) => (
                  <tr key={m.id}>
                    <td>
                      {m.name}
                      {m.definition && <div className="muted">{m.definition}</div>}
                    </td>
                    <td>{m.unit ?? '-'}</td>
                    <td>{formatNumber(m.baseline)}</td>
                    <td>{formatNumber(m.target)}</td>
                    <td>{formatNumber(m.lsl)}</td>
                    <td>{formatNumber(m.usl)}</td>
                    <td>
                      {m.ppbRef ?? '-'}
                      {m.adjustmentNote && <div className="muted">ปรับ: {m.adjustmentNote}</div>}
                    </td>
                    <td className="button-row">
                      <ActionButton tone="secondary" blockers={ro} showReasons={false} onClick={() => { setMetric(toMetricForm(m)); }}>
                        แก้ไข
                      </ActionButton>
                      <ActionButton tone="danger" blockers={ro} showReasons={false} onClick={() => { setRemoving({ kind: 'metric', id: m.id, title: m.name }); }}>
                        ลบ
                      </ActionButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ro.length > 0 && <p className="blocker-text">{ro.join(' / ')}</p>}
      </section>

      <ConfirmDialog
        open={evidence !== null}
        title="เพิ่มหลักฐาน"
        busy={busy}
        confirmText="บันทึก"
        confirmDisabled={!evidence || evidence.title.trim() === ''}
        onCancel={() => { setEvidence(null); }}
        onConfirm={() => {
          if (!evidence) return;
          void run((version) => carApi.addEvidence(car.id, version, evidence), 'เพิ่มหลักฐานแล้ว').then((ok) => {
            if (ok) setEvidence(null);
          });
        }}
      >
        {evidence && <EvidenceFields value={evidence} onChange={setEvidence} />}
      </ConfirmDialog>

      <ConfirmDialog
        open={metric !== null}
        title={metric?.id ? 'แก้ไขตัวชี้วัด' : 'เพิ่มตัวชี้วัด'}
        busy={busy}
        confirmText="บันทึก"
        confirmDisabled={!metric || metric.name.trim() === ''}
        onCancel={() => { setMetric(null); }}
        onConfirm={() => { void saveMetric(); }}
      >
        {metric && (
          <div className="form-grid">
            <FormField label="ชื่อตัวชี้วัด" required>
              <input value={metric.name} onChange={(e) => { setMetric({ ...metric, name: e.target.value }); }} />
            </FormField>
            <FormField label="หน่วย">
              <input value={metric.unit} onChange={(e) => { setMetric({ ...metric, unit: e.target.value }); }} />
            </FormField>
            <FormField label="นิยาม">
              <textarea rows={2} value={metric.definition} onChange={(e) => { setMetric({ ...metric, definition: e.target.value }); }} />
            </FormField>
            <FormField label="แหล่งข้อมูล">
              <input value={metric.dataSource} onChange={(e) => { setMetric({ ...metric, dataSource: e.target.value }); }} />
            </FormField>
            {(['baseline', 'target', 'lsl', 'usl'] as const).map((k) => (
              <FormField key={k} label={{ baseline: 'Baseline', target: 'เป้าหมาย', lsl: 'LSL', usl: 'USL' }[k]}>
                <input type="number" step="any" value={metric[k]} onChange={(e) => { setMetric({ ...metric, [k]: e.target.value }); }} />
              </FormField>
            ))}
            <FormField label="อ้างอิง PPB (Process Performance Baseline)">
              <input value={metric.ppbRef} onChange={(e) => { setMetric({ ...metric, ppbRef: e.target.value }); }} />
            </FormField>
            <FormField label="หมายเหตุการปรับค่า" hint="ระบุเมื่อ USL/LSL ต่างจาก PPB">
              <input value={metric.adjustmentNote} onChange={(e) => { setMetric({ ...metric, adjustmentNote: e.target.value }); }} />
            </FormField>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={removing !== null}
        title={`ยืนยันการลบ "${removing?.title ?? ''}"`}
        tone="danger"
        confirmText="ลบ"
        busy={busy}
        onCancel={() => { setRemoving(null); }}
        onConfirm={() => {
          if (!removing) return;
          const r = removing;
          void run(
            (version) =>
              r.kind === 'evidence' ? carApi.removeEvidence(car.id, version, r.id) : carApi.deleteMetric(car.id, version, r.id),
            'ลบแล้ว',
          ).then((ok) => {
            if (ok) setRemoving(null);
          });
        }}
      >
        <p>การลบนี้จะถูกบันทึกใน audit log</p>
      </ConfirmDialog>
    </div>
  );
}
