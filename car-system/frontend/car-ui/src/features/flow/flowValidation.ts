/*
 * ตรวจข้อมูลของแต่ละขั้นฝั่ง UI ก่อนกด "บันทึกและไปขั้นถัดไป" (กติกาเดียวกับ FlowValidator ฝั่ง backend).
 * backend ตรวจซ้ำเสมอ — ฝั่ง UI มีไว้ให้ผู้ใช้เห็นข้อผิดพลาดทันทีและไม่ส่งคำขอที่รู้ว่าไม่ผ่าน.
 */
import type { AnalysisTechnique } from './analysisTechniques';
import type { ProcessType } from './step1Metadata';
import type {
  ConfirmedCause,
  FlowAction,
  FlowProblem,
  MeasureInput,
  ProblemGroup,
  RootCauseAnalysis,
  ScopeInput,
} from '../../api/flowTypes';

/** ข้อผิดพลาดต่อช่อง: key = ชื่อช่อง (รูปแบบเดียวกับ backend เช่น problems[0].name) */
export type FieldErrors = Record<string, string>;

/** ความยาวสูงสุดของชื่อ */
export const MAX_NAME = 200;
/** ความยาวสูงสุดของข้อความยาว */
export const MAX_TEXT = 2000;
/** ช่วงวันที่สูงสุด (วัน) */
export const MAX_RANGE_DAYS = 3 * 366;
/** คอลัมน์มาตรฐานของตารางปัญหา */
export const DEFAULT_COLUMNS = ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight', 'metricValue'] as const;

/**
 * เพิ่มข้อผิดพลาด (เก็บข้อความแรกของแต่ละช่อง).
 * @param e ที่เก็บ
 * @param field ชื่อช่อง
 * @param message ข้อความ
 */
function add(e: FieldErrors, field: string, message: string): void {
  // Step 1: ไม่ทับข้อความเดิม
  e[field] ??= message;
}

/**
 * ตรวจข้อความบังคับ.
 * @param e ที่เก็บ
 * @param field ชื่อช่อง
 * @param value ค่า
 * @param label ชื่อที่แสดง
 * @param max ความยาวสูงสุด
 */
function required(e: FieldErrors, field: string, value: string | null | undefined, label: string, max: number): void {
  // Step 1: ว่าง หรือยาวเกิน
  if (!value || !value.trim()) {
    add(e, field, `กรุณากรอก${label}`);
  } else if (value.length > max) {
    add(e, field, `${label}ต้องไม่เกิน ${String(max)} ตัวอักษร`);
  }
}

/**
 * น้ำหนักต้องอยู่ระหว่าง 1–10.
 * @param w ค่า
 * @returns true ถ้าถูกต้อง
 */
export function validWeight(w: number | string): boolean {
  const text = String(w).trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return false;
  const value = Number(text);
  return Number.isFinite(value) && value >= 1 && value <= 10;
}

/**
 * จำนวนวันระหว่างวันที่ ISO สองวัน.
 * @param from วันเริ่ม
 * @param to วันสิ้นสุด
 * @returns จำนวนวัน
 */
function daysBetween(from: string, to: string): number {
  // Step 1: ใช้ UTC เพื่อตัดผลของเขตเวลา
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/**
 * ขั้นที่ 1: ชื่อ ระดับ ขอบเขต และเทคนิค.
 * Organization CAR = เลือก ≥ 2 โครงการ หรือช่วงวันที่; Project CAR = 1 โครงการพอดี.
 * @param s ค่าในฟอร์ม
 * @returns ข้อผิดพลาด
 */
export function validateScope(
  s: ScopeInput,
  selectedTechniques?: readonly AnalysisTechnique[],
  process?: ProcessType | null,
  period?: { from: string; to: string },
): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ชื่อ
  required(e, 'title', s.title, 'ชื่อ CAR', MAX_NAME);
  // Step 2: ขอบเขตตามระดับ
  if (s.level === 'PROJECT') {
    if (s.mode !== 'PROJECTS') {
      add(e, 'mode', 'Project CAR ต้องเลือกโครงการ (ไม่ใช้ช่วงวันที่)');
    } else if (s.projectCodes.length !== 1) {
      add(e, 'projectCodes', 'Project CAR ต้องเลือกโครงการ 1 โครงการพอดี');
    }
  } else if (s.mode === 'PROJECTS') {
    if (s.projectCodes.length < 2) {
      add(e, 'projectCodes', 'Organization CAR ต้องเลือกอย่างน้อย 2 โครงการ');
    }
  } else if (!s.from || !s.to) {
    add(e, 'from', 'กรุณาระบุวันเริ่มและวันสิ้นสุด');
  } else if (s.to < s.from) {
    add(e, 'to', 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');
  } else if (daysBetween(s.from, s.to) > MAX_RANGE_DAYS) {
    add(e, 'to', 'ช่วงวันที่ต้องไม่เกิน 3 ปี');
  }
  // Step 3: Period (Date to ต้องไม่ก่อน Date from)
  if (period && period.from && period.to && period.to < period.from) {
    add(e, 'periodTo', 'Date to ต้องไม่ก่อน Date from');
  }
  // Step 4: Process (เมื่อส่งค่าเข้ามาตรวจ)
  if (process !== undefined && !process) {
    add(e, 'process', 'กรุณาเลือก Process');
  }
  // Step 5: เทคนิควิเคราะห์ (FMEA ระบบเลือกให้อัตโนมัติเสมอ ส่วน PICK Chart / Histogram / Pareto เป็นทางเลือก)
  if (selectedTechniques !== undefined && selectedTechniques.length === 0) {
    add(e, 'techniques', 'กรุณาเลือกเทคนิควิเคราะห์อย่างน้อย 1 เทคนิค');
  }
  return e;
}

/**
 * ขั้นที่ 2: ตารางปัญหา.
 * @param problems ปัญหา
 * @param allowedProjects โครงการที่อยู่ในขอบเขต (null = ทุกโครงการ เช่น Org แบบช่วงวันที่)
 * @returns ข้อผิดพลาด
 */
export function validateProblems(problems: FlowProblem[], allowedProjects: string[] | null): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ต้องมีอย่างน้อย 1 รายการ
  if (problems.length === 0) {
    add(e, 'problems', 'ต้องมีปัญหาอย่างน้อย 1 รายการ');
    return e;
  }
  // Step 2: ตรวจทีละแถว
  const ids = new Set<string>();
  const duplicates = new Set<string>();
  problems.forEach((p, i) => {
    const f = `problems[${String(i)}]`;
    if (!p.id.trim() || p.id.length > 50 || ids.has(p.id)) {
      add(e, `${f}.id`, 'รหัสปัญหาว่าง ยาวเกิน หรือซ้ำ');
    }
    ids.add(p.id);
    const duplicateKey = JSON.stringify([
      p.name,
      p.category,
      p.description,
      p.projectCode,
      p.frequency,
      normalizedWeight(p.weight),
      p.metricValue === null || p.metricValue === undefined || String(p.metricValue).trim() === ''
        ? ''
        : normalizedWeight(p.metricValue),
    ]);
    if (p.name.trim().length > 0 && duplicates.has(duplicateKey)) {
      add(e, `${f}.name`, 'ข้อมูลซ้ำกับรายการเดิมหรือแถวอื่นในไฟล์');
    }
    if (p.name.trim().length > 0) {
      duplicates.add(duplicateKey);
    }
    if (p.name.length > MAX_TEXT) {
      add(e, `${f}.name`, `ชื่อปัญหาต้องไม่เกิน ${String(MAX_TEXT)} ตัวอักษร`);
    }
    if (p.category.length > MAX_NAME) {
      add(e, `${f}.category`, `หมวดต้องไม่เกิน ${String(MAX_NAME)} ตัวอักษร`);
    }
    if (!p.projectCode) {
      add(e, `${f}.projectCode`, 'กรุณาเลือกโครงการ');
    } else if (allowedProjects && !allowedProjects.includes(p.projectCode)) {
      add(e, `${f}.projectCode`, `โครงการ ${p.projectCode} อยู่นอกขอบเขตของ CAR นี้`);
    }
    if ((p.description ?? '').length > MAX_TEXT) {
      add(e, `${f}.description`, `รายละเอียดต้องไม่เกิน ${String(MAX_TEXT)} ตัวอักษร`);
    }
    if (!Number.isInteger(p.frequency) || p.frequency < 0 || p.frequency > 1_000_000) {
      add(e, `${f}.frequency`, 'ความถี่ต้องเป็นจำนวนเต็ม 0–1,000,000');
    }
    if (!validWeight(p.weight)) {
      add(e, `${f}.weight`, 'น้ำหนักต้องอยู่ระหว่าง 1–10');
    }
    if (p.metricValue !== undefined && p.metricValue !== null && String(p.metricValue).trim() !== '') {
      const mv = Number(p.metricValue);
      if (!Number.isFinite(mv)) {
        add(e, `${f}.metricValue`, 'Metric Value ต้องเป็นตัวเลข');
      }
    }
  });
  // Step 3: ความถี่รวม
  if (problems.reduce((s, p) => s + (Number.isFinite(p.frequency) ? p.frequency : 0), 0) <= 0) {
    add(e, 'problems', 'ความถี่รวมต้องมากกว่า 0');
  }
  return e;
}

function normalizedWeight(weight: number | string): string {
  const text = String(weight).trim();
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match || (!match[2] && !match[3])) return text;

  const sign = match[1] === '-' ? '-' : '';
  let digits = `${match[2]}${match[3] ?? ''}`.replace(/^0+/, '') || '0';
  let exponent = Number(match[4] ?? 0) - (match[3]?.length ?? 0);
  if (digits === '0') return '0';
  while (digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    exponent += 1;
  }
  return `${sign}${digits}e${String(exponent)}`;
}

/**
 * ขั้นที่ 3: ทุกปัญหาต้องอยู่ในกลุ่มเดียว ชื่อหมวดไม่ว่างและไม่ซ้ำ.
 * @param groups กลุ่ม
 * @param problems ปัญหา
 * @returns ข้อผิดพลาด
 */
export function validateGroups(groups: ProblemGroup[], problems: FlowProblem[]): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ต้องมีกลุ่ม
  if (groups.length === 0) {
    add(e, 'groups', 'ต้องจัดกลุ่มอย่างน้อย 1 กลุ่ม');
    return e;
  }
  // Step 2: ตรวจชื่อและสมาชิก
  const validProblemIds = new Set(problems.map((p) => p.id));
  const names = new Set<string>();
  const seen = new Set<string>();
  groups.forEach((g, i) => {
    const f = `groups[${String(i)}]`;
    required(e, `${f}.name`, g.name, 'ชื่อหมวด', MAX_NAME);
    const key = g.name.trim().toLowerCase();
    if (key && names.has(key)) {
      add(e, `${f}.name`, `ชื่อหมวด "${g.name.trim()}" ซ้ำกับกลุ่มอื่น`);
    }
    names.add(key);
    if (g.problemIds.length === 0) {
      add(e, `${f}.problemIds`, `กลุ่ม "${g.name}" ยังไม่มีปัญหา`);
    }
    g.problemIds.forEach((pid) => {
      if (!validProblemIds.has(pid)) {
        add(e, `${f}.problemIds`, `ไม่พบปัญหา ${pid}`);
      } else if (seen.has(pid)) {
        add(e, `${f}.problemIds`, `ปัญหา ${pid} อยู่ในหลายกลุ่ม`);
      }
      seen.add(pid);
    });
  });
  // อนุญาตให้มีปัญหาที่ยังไม่ได้จัดกลุ่มเหลืออยู่ได้ (ผู้ใช้เลือกไม่จัดกลุ่มปัญหาที่ไม่ต้องการได้)
  return e;
}

/**
 * ขั้นที่ 4: น้ำหนักของทุกหมวดต้องอยู่ระหว่าง 1–10.
 * @param groups กลุ่ม
 * @param weights น้ำหนัก
 * @returns ข้อผิดพลาด
 */
export function validateWeights(groups: ProblemGroup[], weights: Record<string, number>): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ทีละหมวด
  for (const g of groups) {
    const w = weights[g.id];
    if (w === undefined || !validWeight(w)) {
      add(e, `weights.${g.id}`, `น้ำหนักของหมวด "${g.name}" ต้องอยู่ระหว่าง 1–10`);
    }
  }
  return e;
}

/**
 * ขั้นที่ 5: ต้องเลือกหมวด และต้องมีเหตุผลถ้าไม่ตามผลวิเคราะห์.
 * @param groupId หมวดที่เลือก
 * @param reason เหตุผล
 * @param recommended หมวดที่ระบบแนะนำ
 * @returns ข้อผิดพลาด
 */
export function validateSelection(groupIds: string[], reason: string, recommended: string | null): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: เลือกหมวด
  if (groupIds.length === 0) {
    add(e, 'groupIds', 'กรุณาเลือกหมวดปัญหาที่จะแก้ไขอย่างน้อยหนึ่งหมวด');
    return e;
  }
  // Step 2: เหตุผลเมื่อไม่ตามผล
  const follows = groupIds.length === 1 && groupIds[0] === recommended;
  if (!follows && !reason.trim()) {
    add(e, 'reason', groupIds.length > 1 ? 'เลือกหลายหมวด ต้องระบุเหตุผล' : 'เลือกต่างจากผลวิเคราะห์ ต้องระบุเหตุผล');
  } else if (reason.length > MAX_TEXT) {
    add(e, 'reason', `เหตุผลต้องไม่เกิน ${String(MAX_TEXT)} ตัวอักษร`);
  }
  return e;
}

/**
 * ขั้นที่ 6: ผลวิเคราะห์ต้องมีอย่างน้อย 1 รายการ และช่องหลักของแต่ละวิธีไม่ว่าง.
 * @param a ผลวิเคราะห์
 * @returns ข้อผิดพลาด
 */
export function validateRootCause(a: RootCauseAnalysis | null): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ต้องมีผล
  if (!a || a.items.length === 0) {
    add(e, 'items', 'ต้องมีสาเหตุอย่างน้อย 1 รายการ (กด "ให้ระบบสร้าง" หรือ "เพิ่มรายการ")');
    return e;
  }
  // Step 2: ตรวจตามวิธี
  a.items.forEach((it, i) => {
    const f = `items[${String(i)}]`;
    if (a.method === 'FISHBONE') {
      if (!it.category) add(e, `${f}.category`, 'กรุณาเลือกกิ่ง 6M');
      required(e, `${f}.cause`, it.cause, 'สาเหตุ', 500);
    } else if (a.method === 'FIVE_WHYS') {
      required(e, `${f}.question`, it.question, 'คำถาม', 500);
      required(e, `${f}.answer`, it.answer, 'คำตอบ', 500);
    } else {
      required(e, `${f}.failureMode`, it.failureMode, 'รูปแบบความล้มเหลว', 500);
      required(e, `${f}.cause`, it.cause, 'สาเหตุ', 500);
      for (const k of ['severity', 'occurrence', 'detection'] as const) {
        const v = it[k];
        if (v === null || !Number.isInteger(v) || v < 1 || v > 10) {
          add(e, `${f}.${k}`, 'ค่าต้องเป็นจำนวนเต็ม 1–10');
        }
      }
    }
  });
  return e;
}

/**
 * ขั้นที่ 7: ต้องมีทั้ง Occurrence และ Escape อย่างน้อยอย่างละ 1.
 * @param causes สาเหตุที่ยืนยัน
 * @returns ข้อผิดพลาด
 */
export function validateCauses(causes: ConfirmedCause[]): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ข้อความและประเภท
  causes.forEach((c, i) => {
    required(e, `causes[${String(i)}].text`, c.text, 'สาเหตุ', 500);
    if (!c.kind) add(e, `causes[${String(i)}].kind`, 'กรุณาระบุประเภทสาเหตุ');
  });
  // Step 2: ต้องครบสองประเภท
  if (!causes.some((c) => c.kind === 'OCCURRENCE')) {
    add(e, 'occurrence', 'ต้องยืนยันสาเหตุที่ทำให้เกิด (Occurrence) อย่างน้อย 1 รายการ');
  }
  if (!causes.some((c) => c.kind === 'ESCAPE')) {
    add(e, 'escape', 'ต้องยืนยันสาเหตุที่หลุดรอด (Escape/Detection) อย่างน้อย 1 รายการ');
  }
  return e;
}

/**
 * ขั้นที่ 8: มาตรการต้องมีชื่อ รายละเอียด ผู้รับผิดชอบ กำหนดเสร็จ (ไม่ย้อนหลัง) และสาเหตุที่แก้.
 * @param actions มาตรการ
 * @param today วันนี้ (ISO)
 * @returns ข้อผิดพลาด
 */
export function validateActions(actions: FlowAction[], today: string): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ต้องมีอย่างน้อย 1
  if (actions.length === 0) {
    add(e, 'actions', 'ต้องมีมาตรการอย่างน้อย 1 รายการ');
    return e;
  }
  // Step 2: ทีละรายการ
  actions.forEach((a, i) => {
    const f = `actions[${String(i)}]`;
    required(e, `${f}.title`, a.title, 'ชื่อมาตรการ', MAX_NAME);
    required(e, `${f}.details`, a.details, 'รายละเอียด', MAX_TEXT);
    if (!a.ownerId) add(e, `${f}.ownerId`, 'กรุณาเลือกผู้รับผิดชอบ');
    if (!a.dueDate) add(e, `${f}.dueDate`, 'กรุณาระบุกำหนดเสร็จ');
    else if (a.dueDate < today) add(e, `${f}.dueDate`, 'กำหนดเสร็จต้องไม่ย้อนหลัง');
    if (a.causeIds.length === 0) add(e, `${f}.causeIds`, 'กรุณาเลือกสาเหตุที่มาตรการนี้แก้อย่างน้อย 1 รายการ');
  });
  return e;
}

/**
 * ขั้นที่ 9: ตัวชี้วัด ค่าก่อน/หลัง และวันที่ตรวจ.
 * @param measures ตัวชี้วัด
 * @param checkedOn วันที่ตรวจ
 * @param today วันนี้ (ISO)
 * @returns ข้อผิดพลาด
 */
export function validateEffectiveness(measures: MeasureInput[], checkedOn: string, today: string): FieldErrors {
  const e: FieldErrors = {};
  // Step 1: ต้องมีตัวชี้วัด
  if (measures.length === 0) add(e, 'measures', 'ต้องบันทึกตัวชี้วัดอย่างน้อย 1 รายการ');
  measures.forEach((m, i) => {
    const f = `measures[${String(i)}]`;
    required(e, `${f}.metric`, m.metric, 'ชื่อตัวชี้วัด', MAX_NAME);
    if (!Number.isFinite(m.before) || m.before < 0) add(e, `${f}.before`, 'ค่าก่อนต้องเป็นตัวเลขที่ไม่ติดลบ');
    if (!Number.isFinite(m.after) || m.after < 0) add(e, `${f}.after`, 'ค่าหลังต้องเป็นตัวเลขที่ไม่ติดลบ');
  });
  // Step 2: วันที่ตรวจ
  if (!checkedOn) add(e, 'checkedOn', 'กรุณาระบุวันที่ตรวจ');
  else if (checkedOn > today) add(e, 'checkedOn', 'วันที่ตรวจต้องไม่อยู่ในอนาคต');
  return e;
}

/**
 * มีข้อผิดพลาดหรือไม่.
 * @param e ข้อผิดพลาด
 * @returns true ถ้ามี
 */
export function hasErrors(e: FieldErrors): boolean {
  // Step 1: นับ key
  return Object.keys(e).length > 0;
}
