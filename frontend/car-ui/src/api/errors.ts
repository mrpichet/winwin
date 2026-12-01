import type { FieldErrorItem } from './types';

/** ชนิดของข้อผิดพลาดจาก API (แยกตาม HTTP status / ProblemDetail.code). */
export type ApiErrorKind =
  | 'validation'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'business-rule'
  | 'server'
  | 'network';

/** ข้อมูล ProblemDetail (RFC 9457) ที่ backend ส่งมา. */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  errors?: FieldErrorItem[];
  blockers?: string[];
  warnings?: string[];
  currentVersion?: number;
}

/**
 * ข้อผิดพลาดแบบมีชนิดจาก API — UI ใช้ `kind` เพื่อตัดสินใจแสดงผลโดยไม่ต้องอ่าน status เอง.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly fieldErrors: FieldErrorItem[];
  readonly blockers: string[];
  readonly warnings: string[];
  readonly currentVersion: number | null;

  /**
   * สร้างข้อผิดพลาด.
   * @param kind ชนิด
   * @param status HTTP status (0 = เครือข่าย)
   * @param message ข้อความภาษาไทยสำหรับผู้ใช้
   * @param problem ProblemDetail ต้นฉบับ (ถ้ามี)
   */
  constructor(kind: ApiErrorKind, status: number, message: string, problem?: ProblemDetail) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.fieldErrors = problem?.errors ?? [];
    this.blockers = problem?.blockers ?? [];
    this.warnings = problem?.warnings ?? [];
    this.currentVersion = problem?.currentVersion ?? null;
  }
}

/** ข้อความเริ่มต้นภาษาไทยของแต่ละชนิด. */
const DEFAULT_MESSAGES: Record<ApiErrorKind, string> = {
  validation: 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบแล้วลองอีกครั้ง',
  forbidden: 'คำขอถูกปฏิเสธ (โทเคนความปลอดภัยหมดอายุ) กรุณาโหลดหน้าใหม่',
  'not-found': 'ไม่พบข้อมูลที่ต้องการ อาจถูกลบหรือรีเซ็ตแล้ว',
  conflict: 'ข้อมูลถูกแก้ไขโดยผู้อื่นระหว่างที่คุณเปิดอ่าน กรุณาโหลดข้อมูลล่าสุด',
  'business-rule': 'ไม่สามารถดำเนินการได้ตามกติกาของระบบ',
  server: 'เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง',
  network: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบเครือข่าย',
};

/**
 * แปลง HTTP status เป็นชนิดข้อผิดพลาด.
 * @param status HTTP status
 * @returns ชนิดข้อผิดพลาด
 */
export function kindFromStatus(status: number): ApiErrorKind {
  // Step 1: จับคู่ status ที่ backend ใช้
  switch (status) {
    case 400:
      return 'validation';
    case 403:
      return 'forbidden';
    case 404:
      return 'not-found';
    case 409:
      return 'conflict';
    case 422:
      return 'business-rule';
    default:
      // Step 2: ที่เหลือถือเป็นปัญหาฝั่ง server
      return 'server';
  }
}

/**
 * แปลง ProblemDetail เป็น ApiError.
 * @param status HTTP status
 * @param problem เนื้อหา (อาจไม่ใช่ ProblemDetail)
 * @returns ApiError
 */
export function toApiError(status: number, problem: ProblemDetail | null): ApiError {
  // Step 1: หาชนิดจาก status
  const kind = kindFromStatus(status);
  // Step 2: เลือกข้อความ: 422 ใช้ blockers, 400/404/409 ใช้ detail จาก backend (ภาษาไทย), 500 ใช้ข้อความทั่วไป
  let message = DEFAULT_MESSAGES[kind];
  if (kind === 'business-rule' && problem?.blockers && problem.blockers.length > 0) {
    message = problem.blockers.join(' / ');
  } else if (kind !== 'server' && kind !== 'forbidden' && problem?.detail) {
    message = problem.detail;
  }
  return new ApiError(kind, status, message, problem ?? undefined);
}

/**
 * ข้อผิดพลาดเครือข่าย (fetch ล้มเหลว).
 * @returns ApiError ชนิด network
 */
export function networkError(): ApiError {
  // Step 1: ใช้ข้อความมาตรฐาน
  return new ApiError('network', 0, DEFAULT_MESSAGES.network);
}

/**
 * ข้อความสำหรับแสดงผู้ใช้จากข้อผิดพลาดใด ๆ.
 * @param error ข้อผิดพลาด
 * @returns ข้อความภาษาไทย
 */
export function errorMessage(error: unknown): string {
  // Step 1: ApiError มีข้อความภาษาไทยอยู่แล้ว
  if (error instanceof ApiError) {
    return error.message;
  }
  // Step 2: อื่น ๆ ใช้ข้อความทั่วไป
  return DEFAULT_MESSAGES.server;
}
