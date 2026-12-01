import type { AnalysisData, AnalysisKind, ProblemCandidate, StatTestKind } from '../../api/types';

/**
 * ฟอร์มข้อมูลการวิเคราะห์แบบข้อความ — ผู้ใช้กรอกทีละบรรทัด (คั่นคอลัมน์ด้วย `|`)
 * เพื่อไม่ต้องพึ่งไลบรารีตาราง; ระบบแปลงเป็น AnalysisData ก่อนส่งให้ backend ตรวจ.
 */
export interface AnalysisForm {
  problem: string;
  lines: string;
  rootCause: string;
  statKind: StatTestKind;
  metricDefinition: string;
  dataSource: string;
  beforeLabel: string;
  afterLabel: string;
  before: string;
  after: string;
  confidenceLevel: string;
  sameDefinitionConfirmed: boolean;
  methodName: string;
  tool: string;
  sampleSize: string;
  period: string;
  hypothesis: string;
  resultSummary: string;
  pValue: string;
  ciLow: string;
  ciHigh: string;
  correlational: boolean;
  evidenceUrl: string;
}

/** ค่าเริ่มต้นของฟอร์ม. */
export const EMPTY_ANALYSIS_FORM: AnalysisForm = {
  problem: '',
  lines: '',
  rootCause: '',
  statKind: 'TWO_SAMPLE_T',
  metricDefinition: '',
  dataSource: '',
  beforeLabel: 'ก่อน',
  afterLabel: 'หลัง',
  before: '',
  after: '',
  confidenceLevel: '0.95',
  sameDefinitionConfirmed: false,
  methodName: '',
  tool: '',
  sampleSize: '',
  period: '',
  hypothesis: '',
  resultSummary: '',
  pValue: '',
  ciLow: '',
  ciHigh: '',
  correlational: false,
  evidenceUrl: '',
};

/** คำอธิบายรูปแบบบรรทัดของแต่ละชนิด (แสดงเป็น hint). */
export const LINE_FORMAT: Partial<Record<AnalysisKind, string>> = {
  FISHBONE: 'หนึ่งหมวดต่อบรรทัด: หมวด: สาเหตุ 1; สาเหตุ 2',
  FIVE_WHYS: 'หนึ่งคำถาม "ทำไม" ต่อบรรทัด',
  FMEA: 'Failure mode | ผลกระทบ | สาเหตุ | S | O | D | เหตุผล S | เหตุผล O | เหตุผล D',
  ODC: 'อ้างอิง defect | Defect type | Trigger | Activity | Impact',
  BOTTLENECK: 'ขั้นตอน | เวลาทำงานเฉลี่ย (นาที) | เวลารอเฉลี่ย (นาที) | คิว',
};

/**
 * แยกข้อความเป็นบรรทัดที่ไม่ว่าง.
 * @param text ข้อความ
 * @returns บรรทัด
 */
export function splitLines(text: string): string[] {
  // Step 1: ตัดช่องว่างและบรรทัดว่าง
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/**
 * แยกรายการตัวเลข (คั่นด้วยช่องว่าง จุลภาค หรือขึ้นบรรทัด).
 * @param text ข้อความ
 * @returns ตัวเลข (ค่าที่ไม่ใช่ตัวเลขกลายเป็น NaN ให้ backend แจ้ง error)
 */
export function parseNumbers(text: string): number[] {
  // Step 1: แยกและแปลง
  return text
    .split(/[\s,]+/)
    .filter((t) => t.length > 0)
    .map(Number);
}

/**
 * แปลงข้อความเป็นตัวเลขหรือ null.
 * @param v ข้อความ
 * @returns ตัวเลขหรือ null
 */
function num(v: string | undefined): number | null {
  // Step 1: ว่าง = null
  return v === undefined || v.trim() === '' ? null : Number(v);
}

/**
 * แยกคอลัมน์ด้วย `|`.
 * @param line บรรทัด
 * @returns คอลัมน์
 */
function cols(line: string): string[] {
  // Step 1: แยกและตัดช่องว่าง
  return line.split('|').map((c) => c.trim());
}

/**
 * สร้าง AnalysisData จากฟอร์ม.
 * @param kind ชนิดการวิเคราะห์
 * @param f ฟอร์ม
 * @param candidates ปัญหาที่เสนอของรอบ (ใช้กับ Pareto)
 * @returns ข้อมูลสำหรับส่ง backend
 */
export function toAnalysisData(kind: AnalysisKind, f: AnalysisForm, candidates: ProblemCandidate[]): AnalysisData {
  // Step 1: แปลงตามชนิด
  const lines = splitLines(f.lines);
  switch (kind) {
    case 'PARETO':
      return {
        type: 'PARETO',
        items: candidates.map((c) => ({ id: c.id, no: c.no, category: c.category, frequency: c.frequency, weight: c.weight })),
      };
    case 'FMEA':
      return {
        type: 'FMEA',
        items: lines.map((l, i) => {
          const c = cols(l);
          return {
            id: `fm-${String(i + 1)}`,
            failureMode: c[0] ?? '',
            effect: c[1] ?? '',
            cause: c[2] ?? '',
            severity: num(c[3]) ?? 0,
            occurrence: num(c[4]) ?? 0,
            detection: num(c[5]) ?? 0,
            severityRationale: c[6] ?? '',
            occurrenceRationale: c[7] ?? '',
            detectionRationale: c[8] ?? '',
          };
        }),
      };
    case 'FISHBONE':
      return {
        type: 'FISHBONE',
        problem: f.problem,
        categories: lines.map((l) => {
          const idx = l.indexOf(':');
          const name = idx >= 0 ? l.slice(0, idx).trim() : l;
          const rest = idx >= 0 ? l.slice(idx + 1) : '';
          return { name, causes: rest.split(';').map((s) => s.trim()).filter((s) => s.length > 0) };
        }),
      };
    case 'FIVE_WHYS':
      return { type: 'FIVE_WHYS', problem: f.problem, whys: lines, rootCause: f.rootCause };
    case 'ODC':
      return {
        type: 'ODC',
        records: lines.map((l) => {
          const c = cols(l);
          return { defectRef: c[0] ?? '', defectType: c[1] ?? '', trigger: c[2] ?? '', activity: c[3] ?? '', impact: c[4] ?? '' };
        }),
      };
    case 'BOTTLENECK':
      return {
        type: 'BOTTLENECK',
        steps: lines.map((l) => {
          const c = cols(l);
          return { name: c[0] ?? '', avgProcessMinutes: num(c[1]) ?? 0, avgWaitMinutes: num(c[2]) ?? 0, queueLength: num(c[3]) ?? 0 };
        }),
      };
    case 'STATISTICS':
      return {
        type: 'STATISTICS',
        kind: f.statKind,
        metricDefinition: f.metricDefinition,
        dataSource: f.dataSource,
        beforeLabel: f.beforeLabel,
        afterLabel: f.afterLabel,
        before: parseNumbers(f.before),
        after: f.statKind === 'DESCRIPTIVE' ? [] : parseNumbers(f.after),
        confidenceLevel: num(f.confidenceLevel) ?? 0.95,
        sameDefinitionConfirmed: f.sameDefinitionConfirmed,
      };
    case 'EXTERNAL':
      return {
        type: 'EXTERNAL',
        methodName: f.methodName,
        tool: f.tool,
        sampleSize: num(f.sampleSize),
        period: f.period,
        hypothesis: f.hypothesis,
        resultSummary: f.resultSummary,
        pValue: num(f.pValue),
        ciLow: num(f.ciLow),
        ciHigh: num(f.ciHigh),
        correlational: f.correlational,
        evidenceUrl: f.evidenceUrl,
      };
  }
}

/**
 * แปลง AnalysisData ที่บันทึกแล้วกลับเป็นฟอร์ม (สำหรับแก้ไข).
 * @param data ข้อมูล
 * @returns ฟอร์ม
 */
export function fromAnalysisData(data: AnalysisData): AnalysisForm {
  // Step 1: เริ่มจากค่าว่าง แล้วเติมตามชนิด
  const f: AnalysisForm = { ...EMPTY_ANALYSIS_FORM };
  const s = (n: number | null) => (n === null ? '' : String(n));
  switch (data.type) {
    case 'PARETO':
      return f;
    case 'FMEA':
      f.lines = data.items
        .map((i) =>
          [i.failureMode, i.effect, i.cause, i.severity, i.occurrence, i.detection, i.severityRationale, i.occurrenceRationale, i.detectionRationale].join(' | '),
        )
        .join('\n');
      return f;
    case 'FISHBONE':
      f.problem = data.problem;
      f.lines = data.categories.map((c) => `${c.name}: ${c.causes.join('; ')}`).join('\n');
      return f;
    case 'FIVE_WHYS':
      f.problem = data.problem;
      f.lines = data.whys.join('\n');
      f.rootCause = data.rootCause;
      return f;
    case 'ODC':
      f.lines = data.records.map((r) => [r.defectRef, r.defectType, r.trigger, r.activity, r.impact].join(' | ')).join('\n');
      return f;
    case 'BOTTLENECK':
      f.lines = data.steps.map((r) => [r.name, r.avgProcessMinutes, r.avgWaitMinutes, r.queueLength].join(' | ')).join('\n');
      return f;
    case 'STATISTICS':
      return {
        ...f,
        statKind: data.kind,
        metricDefinition: data.metricDefinition,
        dataSource: data.dataSource,
        beforeLabel: data.beforeLabel,
        afterLabel: data.afterLabel,
        before: data.before.join(', '),
        after: data.after.join(', '),
        confidenceLevel: String(data.confidenceLevel),
        sameDefinitionConfirmed: data.sameDefinitionConfirmed,
      };
    case 'EXTERNAL':
      return {
        ...f,
        methodName: data.methodName,
        tool: data.tool,
        sampleSize: s(data.sampleSize),
        period: data.period,
        hypothesis: data.hypothesis,
        resultSummary: data.resultSummary,
        pValue: s(data.pValue),
        ciLow: s(data.ciLow),
        ciHigh: s(data.ciHigh),
        correlational: data.correlational,
        evidenceUrl: data.evidenceUrl,
      };
  }
}
