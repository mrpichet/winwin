import { useState } from 'react';
import { carApi } from '../../api/endpoints';
import type { CostType } from '../../api/types';
import { ActionButton } from '../../components/ActionButton';
import { FormField } from '../../components/FormField';
import { formatBaht, formatNumber } from '../../lib/format';
import { currentRound, readOnlyReason, useCar } from './context';

/** แถวต้นทุนในฟอร์ม. */
interface CostRow {
  key: string;
  type: CostType;
  label: string;
  quantity: string;
  unitCost: string;
  actionId: string;
}

let rowSeq = 0;

/**
 * สร้าง key ใหม่ของแถว.
 * @returns key
 */
function nextKey(): string {
  // Step 1: เพิ่มตัวนับ
  rowSeq += 1;
  return `row-${String(rowSeq)}`;
}

/**
 * แท็บต้นทุนและบทเรียน: COPQ, ต้นทุนมาตรการ, ผลประโยชน์สุทธิ (คำนวณที่ backend) และบทเรียนที่ได้รับ.
 * @returns JSX
 */
export function CostsTab() {
  // Step 1: ข้อมูลพื้นฐาน
  const { detail, run, busy } = useCar();
  const car = detail.car;
  const round = currentRound(detail);
  const ro = readOnlyReason(detail);
  const [rows, setRows] = useState<CostRow[]>(
    car.costItems.map((c) => ({
      key: nextKey(),
      type: c.type,
      label: c.label,
      quantity: String(c.quantity),
      unitCost: String(c.unitCost),
      actionId: c.actionId ?? '',
    })),
  );
  const [lessons, setLessons] = useState(car.lessonsLearned ?? '');
  /**
   * แก้ไขแถว.
   * @param key key ของแถว
   * @param patch ค่าที่เปลี่ยน
   */
  const update = (key: string, patch: Partial<CostRow>) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const s = detail.cost;
  // Step 2: render
  return (
    <div className="stack">
      <section className="card">
        <h2>สรุปต้นทุน</h2>
        <ul className="stat-grid" aria-label="สรุปต้นทุน">
          <li className="stat-card">
            <span className="stat-value">{formatBaht(s.copq)}</span>
            <span className="stat-label">COPQ (ต้นทุนจากปัญหา)</span>
          </li>
          <li className="stat-card">
            <span className="stat-value">{formatBaht(s.actionCost)}</span>
            <span className="stat-label">ต้นทุนมาตรการ</span>
          </li>
          <li className={`stat-card${s.netBenefit < 0 ? ' stat-danger' : ''}`}>
            <span className="stat-value">{formatBaht(s.netBenefit)}</span>
            <span className="stat-label">ผลประโยชน์สุทธิ (COPQ − ต้นทุนมาตรการ)</span>
          </li>
          <li className="stat-card">
            <span className="stat-value">{s.benefitRatio === null ? '-' : `${formatNumber(s.benefitRatio)} เท่า`}</span>
            <span className="stat-label">อัตราส่วน COPQ ต่อต้นทุนมาตรการ</span>
          </li>
        </ul>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>รายการต้นทุน</h2>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRows((rs) => [...rs, { key: nextKey(), type: 'PROBLEM', label: '', quantity: '1', unitCost: '0', actionId: '' }]);
            }}
          >
            + เพิ่มแถว
          </button>
        </div>
        {rows.length === 0 && <p className="muted">ยังไม่มีรายการต้นทุน</p>}
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">ชนิด</th>
                  <th scope="col">รายการ</th>
                  <th scope="col">จำนวน</th>
                  <th scope="col">ต้นทุนต่อหน่วย (บาท)</th>
                  <th scope="col">มาตรการ</th>
                  <th scope="col">รวม</th>
                  <th scope="col">
                    <span className="visually-hidden">ลบ</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <select aria-label="ชนิดต้นทุน" value={r.type} onChange={(e) => { update(r.key, { type: e.target.value as CostType }); }}>
                        <option value="PROBLEM">ต้นทุนจากปัญหา (COPQ)</option>
                        <option value="ACTION">ต้นทุนมาตรการ</option>
                      </select>
                    </td>
                    <td>
                      <input aria-label="รายการ" value={r.label} onChange={(e) => { update(r.key, { label: e.target.value }); }} />
                    </td>
                    <td>
                      <input aria-label="จำนวน" type="number" step="any" min={0} value={r.quantity} onChange={(e) => { update(r.key, { quantity: e.target.value }); }} />
                    </td>
                    <td>
                      <input aria-label="ต้นทุนต่อหน่วย" type="number" step="any" min={0} value={r.unitCost} onChange={(e) => { update(r.key, { unitCost: e.target.value }); }} />
                    </td>
                    <td>
                      <select aria-label="มาตรการ" value={r.actionId} disabled={r.type !== 'ACTION'} onChange={(e) => { update(r.key, { actionId: e.target.value }); }}>
                        <option value="">— ไม่ระบุ —</option>
                        {(round?.actions ?? []).map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{formatBaht((Number(r.quantity) || 0) * (Number(r.unitCost) || 0))}</td>
                    <td>
                      <button type="button" className="btn btn-link" onClick={() => { setRows((rs) => rs.filter((x) => x.key !== r.key)); }}>
                        ลบ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted">ยอดรวมในตารางเป็นตัวช่วยกรอกเท่านั้น ตัวเลขสรุปด้านบนคำนวณโดย backend หลังบันทึก</p>
        <div className="form-actions">
          <ActionButton
            blockers={ro}
            busy={busy}
            onClick={() => {
              void run(
                (version) =>
                  carApi.costs(
                    car.id,
                    version,
                    rows.map((r) => ({
                      type: r.type,
                      label: r.label,
                      quantity: Number(r.quantity),
                      unitCost: Number(r.unitCost),
                      actionId: r.type === 'ACTION' && r.actionId ? r.actionId : null,
                    })),
                  ),
                'บันทึกต้นทุนแล้ว',
              );
            }}
          >
            บันทึกต้นทุน
          </ActionButton>
        </div>
      </section>

      <section className="card">
        <h2>บทเรียนที่ได้รับ (Lessons Learned)</h2>
        <FormField label="บทเรียน" hint="แนะนำให้บันทึกก่อนปิด CAR และจะแสดงในหน้าบทเรียนเพื่อค้นหาภายหลัง">
          <textarea rows={5} maxLength={4000} value={lessons} onChange={(e) => { setLessons(e.target.value); }} />
        </FormField>
        <div className="form-actions">
          <ActionButton
            blockers={ro}
            busy={busy}
            onClick={() => {
              void run((version) => carApi.lessons(car.id, version, lessons), 'บันทึกบทเรียนแล้ว');
            }}
          >
            บันทึกบทเรียน
          </ActionButton>
        </div>
      </section>
    </div>
  );
}
