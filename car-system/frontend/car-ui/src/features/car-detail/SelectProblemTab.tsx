import { useState } from 'react';
import { carApi } from '../../api/endpoints';
import type { ProblemCandidate, ProblemCollection } from '../../api/types';
import { useSession } from '../../app/session';
import { ActionButton } from '../../components/ActionButton';
import { ChecklistPanel } from '../../components/ChecklistPanel';
import { ParetoChart } from '../../components/charts/ParetoChart';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { formatDate, formatDateTime, todayIso } from '../../lib/date';
import { formatPercent } from '../../lib/format';
import { ROLE_LABEL, SELECTION_LABEL } from '../../lib/labels';
import { currentRound, readOnlyReason, useCar } from './context';
import { useApprovalCheck } from './useApprovalCheck';

interface CandidateForm {
  id: string | null;
  category: string;
  description: string;
  frequency: string;
  weight: string;
  source: string;
}

const EMPTY_CAND: CandidateForm = { id: null, category: '', description: '', frequency: '', weight: '1', source: '' };

/**
 * แท็บ "คัดเลือกปัญหา (Select Problem)": Problem Collection, ปัญหาที่เสนอ, Pareto และการคัดเลือก/อนุมัติ.
 * @returns JSX
 */
export function SelectProblemTab() {
  // Step 1: ข้อมูลพื้นฐาน
  const { detail, run, busy, settings } = useCar();
  const { yearFormat, userName, actor } = useSession();
  const car = detail.car;
  const round = currentRound(detail);
  const candidates = round?.problemCandidates ?? [];
  const latest = round?.selectionHistory.at(-1) ?? null;
  const ro = readOnlyReason(detail);
  const candBlockers = detail.candidatesEditable.allowed ? [] : detail.candidatesEditable.blockers;
  const approvalCheck = useApprovalCheck(car.id, car.version, actor?.id);
  // Step 2: state ของฟอร์ม
  const [pc, setPc] = useState<ProblemCollection>(car.problemCollection);
  const [cand, setCand] = useState<CandidateForm | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csv, setCsv] = useState('');
  const [replace, setReplace] = useState(false);
  const [selected, setSelected] = useState<string[]>(latest?.selectedCandidateIds ?? []);
  const [summary, setSummary] = useState(latest?.decisionSummary ?? '');
  const [rationale, setRationale] = useState(latest?.rationale ?? '');
  const [approveOpen, setApproveOpen] = useState(false);
  const [approvedDate, setApprovedDate] = useState(todayIso());
  const [returnOpen, setReturnOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [deleting, setDeleting] = useState<ProblemCandidate | null>(null);
  /**
   * สลับการเลือกปัญหา.
   * @param id id ของปัญหา
   */
  const toggle = (id: string) => {
    setSelected((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  };
  // Step 3: บันทึกปัญหาที่เสนอ
  const saveCandidate = async () => {
    if (!cand) return;
    const ok = await run(
      (version) =>
        carApi.saveCandidate(car.id, cand.id, {
          version,
          category: cand.category,
          description: cand.description,
          frequency: Number(cand.frequency || '0'),
          weight: cand.weight.trim() === '' ? null : Number(cand.weight),
          source: cand.source,
        }),
      cand.id ? 'แก้ไขปัญหาที่เสนอแล้ว' : 'เพิ่มปัญหาที่เสนอแล้ว',
    );
    if (ok) setCand(null);
  };
  // Step 4: อ่านไฟล์ CSV
  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 100_000) {
      setCsv('');
      return;
    }
    void file.text().then(setCsv);
  };
  const approveCheck = approvalCheck('PROBLEM_SELECTION');
  const approveBlockers =
    latest?.status !== 'PENDING' ? ['ไม่มีการคัดเลือกที่รออนุมัติ'] : approveCheck ? approveCheck.blockers : [];
  // Step 5: render
  return (
    <div className="stack">
      <section className="card">
        <h2>ข้อมูลการรวบรวมปัญหา (Problem Collection Information)</h2>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void run((v) => carApi.problemCollection(car.id, v, pc), 'บันทึกข้อมูลการรวบรวมปัญหาแล้ว');
          }}
        >
          <FormField label="คำอธิบายปัญหา (Problem statement)" required>
            <textarea rows={3} value={pc.description ?? ''} onChange={(e) => { setPc({ ...pc, description: e.target.value }); }} />
          </FormField>
          <FormField label="ช่วงเวลา">
            <input value={pc.periodLabel ?? ''} onChange={(e) => { setPc({ ...pc, periodLabel: e.target.value }); }} />
          </FormField>
          <FormField label="ตั้งแต่">
            <input type="date" value={pc.periodStart ?? ''} onChange={(e) => { setPc({ ...pc, periodStart: e.target.value || null }); }} />
          </FormField>
          <FormField label="ถึง">
            <input type="date" value={pc.periodEnd ?? ''} onChange={(e) => { setPc({ ...pc, periodEnd: e.target.value || null }); }} />
          </FormField>
          <FormField label="ชนิดข้อมูล">
            <select value={pc.dataType ?? ''} onChange={(e) => { setPc({ ...pc, dataType: e.target.value }); }}>
              {(settings?.dataTypes ?? ['Problem', 'Defect']).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Organizational Focus">
            <select value={pc.organizationalFocusId ?? ''} onChange={(e) => { setPc({ ...pc, organizationalFocusId: e.target.value || null }); }}>
              <option value="">— ไม่ระบุ —</option>
              {settings?.organizationalFocus.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="อ้างอิง baseline">
            <input value={pc.baselineRef ?? ''} onChange={(e) => { setPc({ ...pc, baselineRef: e.target.value }); }} />
          </FormField>
          <FormField label="หมายเหตุ">
            <input value={pc.remark ?? ''} onChange={(e) => { setPc({ ...pc, remark: e.target.value }); }} />
          </FormField>
          <div className="form-actions">
            <ActionButton blockers={ro} busy={busy} onClick={() => { void run((v) => carApi.problemCollection(car.id, v, pc), 'บันทึกข้อมูลการรวบรวมปัญหาแล้ว'); }}>
              บันทึก
            </ActionButton>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>ปัญหาที่เสนอ (Problem Candidates) — รอบที่ {round?.number ?? '-'}</h2>
          <div className="button-row">
            <ActionButton blockers={candBlockers} showReasons={false} onClick={() => { setCand(EMPTY_CAND); }}>
              + เพิ่มปัญหา
            </ActionButton>
            <ActionButton tone="secondary" blockers={candBlockers} showReasons={false} onClick={() => { setCsvOpen(true); }}>
              นำเข้า CSV
            </ActionButton>
          </div>
        </div>
        {candBlockers.length > 0 && <p className="blocker-text">แก้ไขรายการไม่ได้: {candBlockers.join(' / ')}</p>}
        {candidates.length === 0 ? (
          <p className="muted">ยังไม่มีปัญหาที่เสนอ เพิ่มทีละรายการหรือนำเข้าจาก CSV</p>
        ) : (
          <div className="table-wrap">
            <table className="table" data-testid="candidate-table">
              <thead>
                <tr>
                  <th scope="col">ลำดับ</th>
                  <th scope="col">หมวดปัญหา</th>
                  <th scope="col">รายละเอียด</th>
                  <th scope="col">ความถี่</th>
                  <th scope="col">น้ำหนัก</th>
                  <th scope="col">แหล่งที่มา</th>
                  <th scope="col">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr key={c.id}>
                    <td>{c.no}</td>
                    <td>{c.category}</td>
                    <td>{c.description ?? '-'}</td>
                    <td>{c.frequency}</td>
                    <td>{c.weight}</td>
                    <td>{c.source ?? '-'}</td>
                    <td className="button-row">
                      <ActionButton
                        tone="secondary"
                        blockers={candBlockers}
                        showReasons={false}
                        onClick={() => {
                          setCand({
                            id: c.id,
                            category: c.category,
                            description: c.description ?? '',
                            frequency: String(c.frequency),
                            weight: String(c.weight),
                            source: c.source ?? '',
                          });
                        }}
                      >
                        แก้ไข
                      </ActionButton>
                      <ActionButton tone="danger" blockers={candBlockers} showReasons={false} onClick={() => { setDeleting(c); }}>
                        ลบ
                      </ActionButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Pareto</h2>
        {detail.pareto.rows.length > 0 ? (
          <>
            <ParetoChart result={detail.pareto} onSelect={toggle} />
            <p className="muted">กดแท่งเพื่อเลือก/ยกเลิกปัญหาในการคัดเลือกด้านล่าง</p>
            <div className="table-wrap">
              <table className="table table-compact" data-testid="pareto-table">
                <thead>
                  <tr>
                    <th scope="col">อันดับ</th>
                    <th scope="col">หมวดปัญหา</th>
                    <th scope="col">คะแนน</th>
                    <th scope="col">Cum.</th>
                    <th scope="col">Cum. %</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.pareto.rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.rank}</td>
                      <td>{r.category}</td>
                      <td>{r.score}</td>
                      <td>{r.cumulative}</td>
                      <td>{formatPercent(r.cumulativePercent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="muted">{detail.pareto.message ?? 'ยังไม่มีข้อมูลสำหรับ Pareto'}</p>
        )}
      </section>

      <section className="card">
        <h2>การคัดเลือกปัญหา (Problem Selection)</h2>
        {latest && (
          <p>
            ฉบับที่ {latest.revision}: <span className={`tag tag-${latest.status === 'APPROVED' ? 'success' : 'warning'}`}>{SELECTION_LABEL[latest.status]}</span>
            {latest.approvedBy && (
              <>
                {' '}
                อนุมัติโดย {userName(latest.approvedBy)} ({latest.approverRole ? ROLE_LABEL[latest.approverRole] : '-'}) วันที่{' '}
                {formatDate(latest.approvedDate, yearFormat)}
              </>
            )}
            {latest.changeNote && <span className="warning-text"> — {latest.changeNote}</span>}
          </p>
        )}
        <fieldset className="selection-list">
          <legend>เลือกปัญหาที่จะแก้ไขในรอบนี้</legend>
          {candidates.map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={selected.includes(c.id)} onChange={() => { toggle(c.id); }} />
              {c.no}. {c.category} (ความถี่ {c.frequency})
            </label>
          ))}
        </fieldset>
        <FormField label="สรุปการตัดสินใจ (Decision summary)" hint="กดปุ่มด้านล่างเพื่อใช้ร่างที่ระบบสร้างจาก Pareto">
          <textarea rows={3} value={summary} onChange={(e) => { setSummary(e.target.value); }} />
        </FormField>
        {detail.draftSummary && (
          <button type="button" className="btn btn-link" onClick={() => { setSummary(detail.draftSummary ?? ''); }}>
            ใช้ร่างสรุปจากระบบ
          </button>
        )}
        <FormField label="เหตุผล (Rationale)">
          <textarea rows={2} value={rationale} onChange={(e) => { setRationale(e.target.value); }} />
        </FormField>
        <ChecklistPanel
          title="คำเตือนการคัดเลือก"
          items={[]}
          emptyText={detail.selectionWarnings.length === 0 ? 'ไม่มีคำเตือน' : ''}
          warnings={detail.selectionWarnings}
        />
        <div className="button-row">
          <ActionButton
            blockers={ro}
            busy={busy}
            onClick={() => {
              void run(
                (version) => carApi.saveSelection(car.id, { version, selectedCandidateIds: selected, decisionSummary: summary, rationale }),
                'บันทึกการคัดเลือกปัญหาแล้ว (รออนุมัติ)',
              );
            }}
          >
            บันทึกการคัดเลือก
          </ActionButton>
          <ActionButton blockers={approveBlockers} busy={busy} onClick={() => { setApproveOpen(true); }}>
            อนุมัติการคัดเลือก
          </ActionButton>
          <ActionButton tone="secondary" blockers={latest?.status === 'PENDING' ? [] : ['ไม่มีการคัดเลือกที่รออนุมัติ']} busy={busy} onClick={() => { setReturnOpen(true); }}>
            ส่งกลับแก้ไข
          </ActionButton>
        </div>
        {round && round.selectionHistory.length > 1 && (
          <details>
            <summary>ประวัติการคัดเลือก ({round.selectionHistory.length} ฉบับ)</summary>
            <ul>
              {round.selectionHistory.map((h) => (
                <li key={h.id + String(h.revision)}>
                  ฉบับที่ {h.revision} — {SELECTION_LABEL[h.status]} — แก้ไข {formatDateTime(h.updatedAt, yearFormat)} โดย {userName(h.updatedBy)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <ConfirmDialog
        open={cand !== null}
        title={cand?.id ? 'แก้ไขปัญหาที่เสนอ' : 'เพิ่มปัญหาที่เสนอ'}
        busy={busy}
        confirmText="บันทึก"
        onCancel={() => { setCand(null); }}
        onConfirm={() => { void saveCandidate(); }}
      >
        {cand && (
          <>
            <FormField label="หมวดปัญหา" required>
              <input value={cand.category} onChange={(e) => { setCand({ ...cand, category: e.target.value }); }} />
            </FormField>
            <FormField label="รายละเอียด">
              <textarea rows={2} value={cand.description} onChange={(e) => { setCand({ ...cand, description: e.target.value }); }} />
            </FormField>
            <FormField label="ความถี่" required>
              <input type="number" min={0} value={cand.frequency} onChange={(e) => { setCand({ ...cand, frequency: e.target.value }); }} />
            </FormField>
            <FormField label="น้ำหนัก" hint="ว่าง = 1">
              <input type="number" min={0} step="0.1" value={cand.weight} onChange={(e) => { setCand({ ...cand, weight: e.target.value }); }} />
            </FormField>
            <FormField label="แหล่งที่มา">
              <input value={cand.source} onChange={(e) => { setCand({ ...cand, source: e.target.value }); }} />
            </FormField>
          </>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={csvOpen}
        title="นำเข้าปัญหาจาก CSV"
        busy={busy}
        confirmText="นำเข้า"
        confirmDisabled={csv.trim() === ''}
        onCancel={() => { setCsvOpen(false); }}
        onConfirm={() => {
          void run((v) => carApi.importCandidates(car.id, v, csv, replace), 'นำเข้าปัญหาจาก CSV แล้ว').then((ok) => {
            if (ok) {
              setCsvOpen(false);
              setCsv('');
            }
          });
        }}
      >
        <p className="muted">คอลัมน์: category,frequency,weight,description,source (มีแถวหัวตารางหรือไม่ก็ได้, ไม่เกิน 100 KB)</p>
        <FormField label="เลือกไฟล์ CSV">
          <input type="file" accept=".csv,text/csv" onChange={(e) => { onFile(e.target.files?.[0]); }} />
        </FormField>
        <FormField label="หรือวางข้อมูล CSV">
          <textarea rows={5} value={csv} onChange={(e) => { setCsv(e.target.value); }} />
        </FormField>
        <label className="check">
          <input type="checkbox" checked={replace} onChange={(e) => { setReplace(e.target.checked); }} />
          แทนที่รายการเดิมทั้งหมด
        </label>
      </ConfirmDialog>
      <ConfirmDialog
        open={deleting !== null}
        title="ลบปัญหาที่เสนอ"
        tone="danger"
        confirmText="ลบ"
        busy={busy}
        onCancel={() => { setDeleting(null); }}
        onConfirm={() => {
          const d = deleting;
          if (!d) return;
          void run((v) => carApi.deleteCandidate(car.id, v, d.id), 'ลบปัญหาที่เสนอแล้ว').then(() => { setDeleting(null); });
        }}
      >
        <p>ต้องการลบ "{deleting?.category}" หรือไม่? หากการคัดเลือกได้รับอนุมัติแล้ว จะต้องอนุมัติใหม่</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={approveOpen}
        title="อนุมัติการคัดเลือกปัญหา"
        busy={busy}
        confirmText="อนุมัติ"
        onCancel={() => { setApproveOpen(false); }}
        onConfirm={() => {
          void run((v) => carApi.approveSelection(car.id, v, approvedDate), 'อนุมัติการคัดเลือกปัญหาแล้ว').then((ok) => {
            if (ok) setApproveOpen(false);
          });
        }}
      >
        {approveCheck && approveCheck.warnings.length > 0 && <p className="warning-text">⚠ {approveCheck.warnings.join(' / ')}</p>}
        <FormField label="วันที่อนุมัติ" required>
          <input type="date" value={approvedDate} onChange={(e) => { setApprovedDate(e.target.value); }} />
        </FormField>
      </ConfirmDialog>
      <ConfirmDialog
        open={returnOpen}
        title="ส่งการคัดเลือกกลับแก้ไข"
        busy={busy}
        confirmText="ส่งกลับ"
        confirmDisabled={comment.trim() === ''}
        onCancel={() => { setReturnOpen(false); }}
        onConfirm={() => {
          void run((v) => carApi.returnSelection(car.id, v, comment), 'ส่งกลับแก้ไขแล้ว').then((ok) => {
            if (ok) {
              setReturnOpen(false);
              setComment('');
            }
          });
        }}
      >
        <FormField label="ความเห็น" required>
          <textarea rows={3} value={comment} onChange={(e) => { setComment(e.target.value); }} />
        </FormField>
      </ConfirmDialog>
    </div>
  );
}
