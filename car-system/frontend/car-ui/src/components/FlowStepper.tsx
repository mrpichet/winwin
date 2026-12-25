import { WorkflowStepper, type WorkflowStepperProps } from './WorkflowStepper';

/**
 * แถบขั้นตอนแบบกดเลือกได้ (ใช้กับ CAR Flow 9 ขั้น) — ส่งต่อไปยัง WorkflowStepper แบบ 3 กล่องหลัก.
 * @param props ชื่อขั้น ขั้นที่เปิดอยู่ ขั้นที่ผ่านแล้ว และ callback
 * @returns JSX
 */
export function FlowStepper(props: WorkflowStepperProps) {
  return <WorkflowStepper {...props} />;
}
