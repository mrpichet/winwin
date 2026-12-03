import { useState } from 'react';
import { getSettings, resetSeed, saveFocus, saveProject, saveUser, updateSettings } from '../../api/endpoints';
import { errorMessage } from '../../api/errors';
import type { OrganizationalFocus, Project, Role, Settings, User, YearFormat } from '../../api/types';
import { useSession } from '../../app/session';
import { useToast } from '../../app/toast';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormField } from '../../components/FormField';
import { ErrorState, Skeleton } from '../../components/States';
import { useAsync, useErrorText } from '../../lib/hooks';
import { ROLE_LABEL } from '../../lib/labels';

/** ฟอร์มการตั้งค่าทั่วไป. */
interface GeneralForm {
  yearFormat: YearFormat;
  teams: string;
  processes: string;
  dataTypes: string;
  alertDaysDefault: string;
  followUpDaysDefault: string;
  longHoldDays: string;
  carCodePattern: string;
  fmeaHighSeverity: string;
  fmeaRpnThreshold: string;
  minSampleSizeWarning: string;
}

/**
 * แปลงการตั้งค่าเป็นฟอร์ม.
 * @param s การตั้งค่า
 * @returns ฟอร์ม
 */
function toForm(s: Settings): GeneralForm {
  // Step 1: รายการคั่นด้วยจุลภาค ตัวเลขเป็นสตริง
  return {
    yearFormat: s.yearFormat,
    teams: s.teams.join(', '),
    processes: s.processes.join(', '),
    dataTypes: s.dataTypes.join(', '),
    alertDaysDefault: String(s.alertDaysDefault),
    followUpDaysDefault: String(s.followUpDaysDefault),
    longHoldDays: String(s.longHoldDays),
    carCodePattern: s.carCodePattern,
    fmeaHighSeverity: String(s.fmeaHighSeverity),
    fmeaRpnThreshold: String(s.fmeaRpnThreshold),
    minSampleSizeWarning: String(s.minSampleSizeWarning),
  };
}

/**
 * แยกรายการที่คั่นด้วยจุลภาค.
 * @param v ข้อความ
 * @returns รายการ
 */
function list(v: string): string[] {
  // Step 1: ตัดช่องว่างและค่าว่าง
  return v
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

const ROLES = Object.keys(ROLE_LABEL) as Role[];

/**
 * หน้าการตั้งค่า: ค่าทั่วไป (รวมรูปแบบปี พ.ศ./ค.ศ.), ผู้ใช้, โครงการ, Organizational Focus, วิธีวิเคราะห์ และรีเซ็ตข้อมูลตัวอย่าง.
 * @returns JSX
 */
export function SettingsPage() {
  // Step 1: โหลดการตั้งค่า
  const { refresh } = useSession();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => getSettings(), []);
  const errText = useErrorText(error);
  const [form, setForm] = useState<GeneralForm | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [focus, setFocus] = useState<OrganizationalFocus | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  /**
   * เรียกคำสั่งแก้ไขการตั้งค่าแบบรวมศูนย์.
   * @param fn คำสั่ง (รับ version)
   * @param msg ข้อความเมื่อสำเร็จ
   * @returns true เมื่อสำเร็จ
   */
  const save = async (fn: (version: number) => Promise<Settings>, msg: string): Promise<boolean> => {
    if (!data) return false;
    setBusy(true);
    try {
      const next = await fn(data.version);
      setData(next);
      setForm(null);
      toast.show(msg, 'success');
      await refresh();
      return true;
    } catch (e: unknown) {
      toast.show(errorMessage(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Skeleton rows={8} />;
  if (errText || !data) return <ErrorState message={errText ?? 'ไม่พบข้อมูล'} onRetry={reload} />;
  const f = form ?? toForm(data);
  /**
   * อัปเดตฟอร์มทั่วไป.
   * @param patch ค่าที่เปลี่ยน
   */
  const set = (patch: Partial<GeneralForm>) => {
    setForm({ ...f, ...patch });
  };

  // Step 2: render
  return (
    <div className="page stack">
      <h1>ตั้งค่า</h1>
      <section className="card">
        <h2>ค่าทั่วไป</h2>
        <div className="form-grid">
          <FormField label="รูปแบบปีที่แสดง">
            <select value={f.yearFormat} onChange={(e) => { set({ yearFormat: e.target.value as YearFormat }); }}>
              <option value="BE">พุทธศักราช (พ.ศ.)</option>
              <option value="CE">คริสต์ศักราช (ค.ศ.)</option>
            </select>
          </FormField>
          <FormField label="รูปแบบรหัส CAR" hint="ต้องมี {NNNN} สำหรับเลขลำดับ ดูตัวอย่างจากค่าปัจจุบัน">
            <input value={f.carCodePattern} onChange={(e) => { set({ carCodePattern: e.target.value }); }} />
          </FormField>
          <FormField label="ทีม (คั่นด้วยจุลภาค)">
            <input value={f.teams} onChange={(e) => { set({ teams: e.target.value }); }} />
          </FormField>
          <FormField label="กระบวนการ (คั่นด้วยจุลภาค)">
            <input value={f.processes} onChange={(e) => { set({ processes: e.target.value }); }} />
          </FormField>
          <FormField label="ชนิดข้อมูลปัญหา (คั่นด้วยจุลภาค)">
            <input value={f.dataTypes} onChange={(e) => { set({ dataTypes: e.target.value }); }} />
          </FormField>
          <FormField label="แจ้งเตือนก่อนครบกำหนด (วัน)">
            <input type="number" min={0} max={365} value={f.alertDaysDefault} onChange={(e) => { set({ alertDaysDefault: e.target.value }); }} />
          </FormField>
          <FormField label="ช่วงติดตามการเกิดซ้ำเริ่มต้น (วัน)">
            <input type="number" min={1} value={f.followUpDaysDefault} onChange={(e) => { set({ followUpDaysDefault: e.target.value }); }} />
          </FormField>
          <FormField label="เกณฑ์พักนาน (วัน)">
            <input type="number" min={1} value={f.longHoldDays} onChange={(e) => { set({ longHoldDays: e.target.value }); }} />
          </FormField>
          <FormField label="FMEA: Severity ที่ถือว่าสูง">
            <input type="number" min={1} max={10} value={f.fmeaHighSeverity} onChange={(e) => { set({ fmeaHighSeverity: e.target.value }); }} />
          </FormField>
          <FormField label="FMEA: เกณฑ์ RPN สูง">
            <input type="number" min={1} max={1000} value={f.fmeaRpnThreshold} onChange={(e) => { set({ fmeaRpnThreshold: e.target.value }); }} />
          </FormField>
          <FormField label="ขนาดตัวอย่างขั้นต่ำที่แนะนำ">
            <input type="number" min={1} value={f.minSampleSizeWarning} onChange={(e) => { set({ minSampleSizeWarning: e.target.value }); }} />
          </FormField>
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || form === null}
            title={form === null ? 'ยังไม่มีการเปลี่ยนแปลง' : undefined}
            onClick={() => {
              void save(
                (version) =>
                  updateSettings({
                    version,
                    yearFormat: f.yearFormat,
                    teams: list(f.teams),
                    processes: list(f.processes),
                    dataTypes: list(f.dataTypes),
                    alertDaysDefault: Number(f.alertDaysDefault),
                    followUpDaysDefault: Number(f.followUpDaysDefault),
                    longHoldDays: Number(f.longHoldDays),
                    carCodePattern: f.carCodePattern,
                    fmeaHighSeverity: Number(f.fmeaHighSeverity),
                    fmeaRpnThreshold: Number(f.fmeaRpnThreshold),
                    minSampleSizeWarning: Number(f.minSampleSizeWarning),
                  }),
                'บันทึกการตั้งค่าแล้ว',
              );
            }}
          >
            บันทึกค่าทั่วไป
          </button>
        </div>
      </section>

      <section className="card">
        <div className="section-head">
          <h2>ผู้ใช้</h2>
          <button type="button" className="btn" onClick={() => { setUser({ id: '', name: '', email: '', roles: ['REPORTER'], team: null, active: true, projects: [] }); }}>
            + เพิ่มผู้ใช้
          </button>
        </div>
        <p className="muted">ระบบนี้ไม่มีการยืนยันตัวตน ผู้ใช้เป็นข้อมูลสำหรับเลือก &quot;ทำงานในนามของ&quot; และตรวจบทบาทตามกติกา</p>
        <div className="table-wrap">
          <table className="table table-compact">
            <thead>
              <tr>
                <th scope="col">ชื่อ</th>
                <th scope="col">อีเมล</th>
                <th scope="col">บทบาท</th>
                <th scope="col">ทีม</th>
                <th scope="col">ใช้งาน</th>
                <th scope="col">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.roles.map((r) => ROLE_LABEL[r]).join(', ')}</td>
                  <td>{u.team ?? '-'}</td>
                  <td>{u.active ? 'ใช่' : 'ไม่'}</td>
                  <td>
                    <button type="button" className="btn btn-link" onClick={() => { setUser(u); }}>
                      แก้ไข
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="section-head">
            <h2>โครงการ</h2>
            <button type="button" className="btn" onClick={() => { setProject({ code: '', name: '', active: true }); }}>
              + เพิ่ม
            </button>
          </div>
          <ul>
            {data.projects.map((p) => (
              <li key={p.code}>
                {p.code} — {p.name} {!p.active && <span className="tag">ปิดใช้งาน</span>}{' '}
                <button type="button" className="btn btn-link" onClick={() => { setProject(p); }}>
                  แก้ไข
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="section-head">
            <h2>Organizational Focus</h2>
            <button type="button" className="btn" onClick={() => { setFocus({ id: '', name: '', description: '', active: true }); }}>
              + เพิ่ม
            </button>
          </div>
          <ul>
            {data.organizationalFocus.map((o) => (
              <li key={o.id}>
                {o.name} {!o.active && <span className="tag">ปิดใช้งาน</span>}{' '}
                <button type="button" className="btn btn-link" onClick={() => { setFocus(o); }}>
                  แก้ไข
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card">
        <h2>วิธีวิเคราะห์</h2>
        <div className="table-wrap">
          <table className="table table-compact">
            <thead>
              <tr>
                <th scope="col">ชื่อ</th>
                <th scope="col">เหมาะกับ</th>
                <th scope="col">ข้อจำกัด</th>
                <th scope="col">ระดมความคิด</th>
                <th scope="col">ใช้งาน</th>
              </tr>
            </thead>
            <tbody>
              {data.analysisMethods.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td>{m.suitableFor ?? '-'}</td>
                  <td>{m.limitations ?? '-'}</td>
                  <td>{m.brainstorming ? 'ใช่ (ใช้หาสมมติฐานเท่านั้น)' : 'ไม่'}</td>
                  <td>{m.active ? 'ใช่' : 'ไม่'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card danger-zone">
        <h2>รีเซ็ตข้อมูลตัวอย่าง</h2>
        <p>ล้างข้อมูลปัจจุบันและโหลดข้อมูลตัวอย่างใหม่ ระบบจะสำรองไฟล์ข้อมูลเดิมก่อนเสมอ</p>
        <button type="button" className="btn btn-danger" data-testid="reset-seed" onClick={() => { setResetOpen(true); }}>
          รีเซ็ตเป็นข้อมูลตัวอย่าง
        </button>
      </section>

      <ConfirmDialog
        open={resetOpen}
        title="ยืนยันการรีเซ็ตข้อมูล"
        tone="danger"
        confirmText="รีเซ็ต"
        busy={busy}
        onCancel={() => { setResetOpen(false); }}
        onConfirm={() => {
          setBusy(true);
          resetSeed()
            .then(async (r) => {
              toast.show(`${r.message}${r.backup ? ` (ไฟล์สำรอง: ${r.backup})` : ''}`, 'success');
              setResetOpen(false);
              await refresh();
              reload();
            })
            .catch((e: unknown) => { toast.show(errorMessage(e), 'error'); })
            .finally(() => { setBusy(false); });
        }}
      >
        <p>ข้อมูล CAR ทั้งหมดที่ไม่ใช่ข้อมูลตัวอย่างจะหายไปจากระบบ (ยังกู้คืนได้จากไฟล์สำรอง) ต้องการดำเนินการต่อหรือไม่?</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={user !== null}
        title={user?.id ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้'}
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!user || user.name.trim() === '' || user.roles.length === 0}
        onCancel={() => { setUser(null); }}
        onConfirm={() => {
          if (!user) return;
          void save((v) => saveUser(v, user), 'บันทึกผู้ใช้แล้ว').then((ok) => {
            if (ok) setUser(null);
          });
        }}
      >
        {user && (
          <div className="stack">
            <FormField label="ชื่อ" required>
              <input value={user.name} onChange={(e) => { setUser({ ...user, name: e.target.value }); }} />
            </FormField>
            <FormField label="อีเมล">
              <input type="email" value={user.email} onChange={(e) => { setUser({ ...user, email: e.target.value }); }} />
            </FormField>
            <FormField label="ทีม">
              <select value={user.team ?? ''} onChange={(e) => { setUser({ ...user, team: e.target.value || null }); }}>
                <option value="">— ไม่ระบุ —</option>
                {data.teams.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </FormField>
            <fieldset>
              <legend>บทบาท</legend>
              {ROLES.map((r) => (
                <label key={r} className="check">
                  <input
                    type="checkbox"
                    checked={user.roles.includes(r)}
                    onChange={() => {
                      setUser({ ...user, roles: user.roles.includes(r) ? user.roles.filter((x) => x !== r) : [...user.roles, r] });
                    }}
                  />
                  {ROLE_LABEL[r]}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>โครงการที่เป็นสมาชิก (ใช้กับสิทธิ์ Project CAR ใน CAR Flow)</legend>
              {data.projects.map((p) => {
                const mine = user.projects ?? [];
                return (
                  <label key={p.code} className="check">
                    <input
                      type="checkbox"
                      checked={mine.includes(p.code)}
                      onChange={() => {
                        setUser({ ...user, projects: mine.includes(p.code) ? mine.filter((x) => x !== p.code) : [...mine, p.code] });
                      }}
                    />
                    {p.code} · {p.name}
                  </label>
                );
              })}
            </fieldset>
            <label className="check">
              <input type="checkbox" checked={user.active} onChange={(e) => { setUser({ ...user, active: e.target.checked }); }} />
              ใช้งาน
            </label>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={project !== null}
        title="โครงการ"
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!project || project.code.trim() === '' || project.name.trim() === ''}
        onCancel={() => { setProject(null); }}
        onConfirm={() => {
          if (!project) return;
          void save((v) => saveProject(v, project), 'บันทึกโครงการแล้ว').then((ok) => {
            if (ok) setProject(null);
          });
        }}
      >
        {project && (
          <div className="stack">
            <FormField label="รหัสโครงการ" required>
              <input value={project.code} onChange={(e) => { setProject({ ...project, code: e.target.value }); }} />
            </FormField>
            <FormField label="ชื่อโครงการ" required>
              <input value={project.name} onChange={(e) => { setProject({ ...project, name: e.target.value }); }} />
            </FormField>
            <label className="check">
              <input type="checkbox" checked={project.active} onChange={(e) => { setProject({ ...project, active: e.target.checked }); }} />
              ใช้งาน
            </label>
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={focus !== null}
        title="Organizational Focus"
        confirmText="บันทึก"
        busy={busy}
        confirmDisabled={!focus || focus.name.trim() === ''}
        onCancel={() => { setFocus(null); }}
        onConfirm={() => {
          if (!focus) return;
          void save((v) => saveFocus(v, focus), 'บันทึก Organizational Focus แล้ว').then((ok) => {
            if (ok) setFocus(null);
          });
        }}
      >
        {focus && (
          <div className="stack">
            <FormField label="ชื่อ" required>
              <input value={focus.name} onChange={(e) => { setFocus({ ...focus, name: e.target.value }); }} />
            </FormField>
            <FormField label="คำอธิบาย">
              <textarea rows={2} value={focus.description ?? ''} onChange={(e) => { setFocus({ ...focus, description: e.target.value }); }} />
            </FormField>
            <label className="check">
              <input type="checkbox" checked={focus.active} onChange={(e) => { setFocus({ ...focus, active: e.target.checked }); }} />
              ใช้งาน
            </label>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
