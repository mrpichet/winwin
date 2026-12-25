import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import { ToastProvider } from '../../../app/toast';
import { saveSelectedTechniques } from '../analysisTechniques';
import { loadFmeaScores, saveFmeaScores } from './step4/step4Storage';
import { Step4Calculation } from './Step4Calculation';
import { Step5Selection } from './Step5Selection';
import { Step6RootCause } from './Step6RootCause';

function makeFlow(): FlowDetail {
  return {
    id: 'flow-8step',
    code: 'FLOW-2026-0008',
    title: '8-Step Workflow Test',
    level: 'ORGANIZATION',
    scope: { level: 'ORGANIZATION', mode: 'PROJECTS', projectCodes: ['PRJ-A', 'PRJ-B'], from: null, to: null },
    technique: 'PARETO',
    alpha: 0.05,
    problems: [
      { id: 'P1', name: 'Req Gap', category: 'Requirement', projectCode: 'PRJ-A', description: null, frequency: 32, weight: 5 },
      { id: 'P2', name: 'Test Bug', category: 'Testing', projectCode: 'PRJ-B', description: null, frequency: 20, weight: 4 },
      { id: 'P3', name: 'Deploy Issue', category: 'Deployment', projectCode: 'PRJ-B', description: null, frequency: 8, weight: 3 },
    ],
    columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight'],
    groups: [
      { id: 'g1', name: 'Requirement', problemIds: ['P1'], origin: 'USER' },
      { id: 'g2', name: 'Testing', problemIds: ['P2'], origin: 'USER' },
      { id: 'g3', name: 'Deployment', problemIds: ['P3'], origin: 'USER' },
    ],
    weights: { g1: 5, g2: 4, g3: 3 },
    selection: { groupIds: ['g1', 'g2', 'g3'], recommendedGroupId: 'g1', followsResult: false, reason: 'แก้ทั้งหมด' },
    rootCause: null,
    causes: [],
    actions: [],
    actionsConfirmed: false,
    effectiveness: null,
    completedStep: 5,
    version: 4,
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    analysis: {
      technique: 'PARETO',
      scores: [
        { groupId: 'g1', name: 'Requirement', frequency: 32, weight: 5, score: 160 },
        { groupId: 'g2', name: 'Testing', frequency: 20, weight: 4, score: 80 },
        { groupId: 'g3', name: 'Deployment', frequency: 8, weight: 3, score: 24 },
      ],
      pareto: {
        totalScore: 264,
        threshold: 80,
        message: null,
        points: [
          { groupId: 'g1', name: 'Requirement', frequency: 32, weight: 5, score: 160, percent: 60.61, cumulativePercent: 60.61, vitalFew: true },
          { groupId: 'g2', name: 'Testing', frequency: 20, weight: 4, score: 80, percent: 30.3, cumulativePercent: 90.91, vitalFew: true },
          { groupId: 'g3', name: 'Deployment', frequency: 8, weight: 3, score: 24, percent: 9.09, cumulativePercent: 100, vitalFew: false },
        ],
      },
      chiSquare: null,
      recommendedGroupId: 'g1',
      recommendationReason: 'แนะนำหมวด Requirement',
    },
    proposal: null,
    canEdit: true,
    llmAvailable: false,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('Step 4, 5, 6 workflow upgrades (8-step flow)', () => {
  it('Step 4: ปุ่มคำนวณอยู่มุมขวาบนข้างเปลี่ยนเทคนิค และบังคับเลือกผลลัพธ์ 1 เทคนิคก่อนไปขั้นที่ 5', async () => {
    const onNext = vi.fn();
    render(
      <ToastProvider>
        <Step4Calculation
          flow={makeFlow()}
          selectedTechniques={['PICK_CHART', 'PARETO']}
          onEditTechniques={vi.fn()}
          onSaved={vi.fn()}
          onNext={onNext}
          onBack={vi.fn()}
        />
      </ToastProvider>,
    );

    const topActions = screen.getByTestId('step4-top-actions');
    expect(topActions.contains(screen.getByTestId('change-techniques'))).toBe(true);
    expect(topActions.contains(screen.getByTestId('step4-calculate'))).toBe(true);

    // FMEA ไม่มีตัวเลือก primary (เปิดใช้งานอัตโนมัติ) ส่วนเทคนิคเสริมสามารถเลือก/ยกเลิกได้โดยไม่ขึ้น error บล็อก
    expect(screen.queryByTestId('choose-primary-FMEA')).toBeNull();
    expect(screen.getByTestId('fmea-auto-bar')).toBeDefined();
    expect(screen.queryByTestId('primary-technique-error')).toBeNull();

    // ตรวจสอบ CAR Information ใน Step 4: แสดง Approved Date / Approved By / CAR Detail, ซ่อน Meeting/Effort/Team Member, และย่อ/ขยายได้
    expect(screen.getByTestId('car-info-approved-date')).toBeDefined();
    expect(screen.getByLabelText('CAR Detail')).toBeDefined();
    expect(screen.queryByTestId('car-info-date')).toBeNull();
    expect(screen.queryByTestId('car-info-attendees')).toBeNull();
    expect(screen.queryByTestId('car-info-duration')).toBeNull();
    expect(screen.queryByTestId('car-info-effort')).toBeNull();
    expect(screen.queryByTestId('car-member-list')).toBeNull();

    // กรอก Approved by & Approved Date แล้วทดสอบย่อ/ขยาย (ค่าต้องคงอยู่)
    fireEvent.change(screen.getByTestId('car-info-approved-by'), { target: { value: 'สมชาย ผู้อนุมัติ' } });
    fireEvent.change(screen.getByTestId('car-info-approved-date'), { target: { value: '2026-12-24' } });
    fireEvent.click(screen.getByTestId('car-info-toggle'));
    expect(screen.queryByTestId('car-info-body')).toBeNull();
    expect(screen.getByTestId('car-info-summary').textContent).toContain('สมชาย ผู้อนุมัติ');
    expect(screen.getByTestId('car-info-summary').textContent).toContain('2026-12-24');
    fireEvent.click(screen.getByTestId('car-info-toggle'));
    expect(screen.getByTestId<HTMLInputElement>('car-info-approved-by').value).toBe('สมชาย ผู้อนุมัติ');
    expect(screen.getByTestId<HTMLInputElement>('car-info-approved-date').value).toBe('2026-12-24');

    // เลือก Pareto เป็นผลลัพธ์หลัก แต่ยังไม่กรอก S/E ใน FMEA → ต้องถูกบล็อกและแสดงข้อความแจ้งเตือน
    fireEvent.click(screen.getByTestId('choose-primary-PARETO'));
    expect(screen.getByTestId('technique-selectable-PARETO').getAttribute('data-selected')).toBe('true');
    fireEvent.click(screen.getByTestId('step-next'));
    expect(screen.getByTestId('fmea-soe-error').textContent).toContain('S, O, E');
    expect(onNext).not.toHaveBeenCalled();

    // กรอก S และ E ให้ครบทุกหมวด (O ถูกคำนวณอัตโนมัติแล้ว) → ผ่านและไปขั้นต่อไปได้
    for (const id of ['g1', 'g2', 'g3']) {
      fireEvent.change(screen.getByTestId(`fmea-s-${id}`), { target: { value: '7' } });
      fireEvent.change(screen.getByTestId(`fmea-d-${id}`), { target: { value: '5' } });
    }
    fireEvent.click(screen.getByTestId('step-next'));
    await waitFor(() => {
      expect(onNext).toHaveBeenCalledTimes(1);
    });
  });

  it('Step 5: ไม่มีปุ่มขึ้น/ลง, รองรับ Drag & Drop และมีปุ่มถังขยะสีแดงสำหรับลบและจัดลำดับใหม่', () => {
    render(
      <ToastProvider>
        <Step5Selection flow={makeFlow()} primaryTechnique="PARETO" onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
      </ToastProvider>,
    );

    expect(screen.queryByRole('button', { name: /ขึ้น/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /ลง/ })).toBeNull();
    expect(screen.getByTestId('priority-rank-g1').textContent).toBe('1');
    expect(screen.getByTestId('priority-rank-g2').textContent).toBe('2');

    // ลบ g1 ออกจากลำดับ → g2 เลื่อนขึ้นเป็นลำดับ 1 ทันที
    fireEvent.click(screen.getByTestId('remove-priority-g1'));
    expect(screen.queryByTestId('priority-row-g1')).toBeNull();
    expect(screen.getByTestId('priority-rank-g2').textContent).toBe('1');
  });

  it('Step 6: แสดง Fishbone แยกตามหมวดที่เลือกในขั้น 5, 5 Whys แบบขั้นบันได และ FMEA Grouped Table พร้อม AP Link', () => {
    // ระบุว่าขั้นที่ 4 เลือกเฉพาะ PARETO (ไม่ได้เลือก FMEA) เพื่อทดสอบการซ่อน Preventive & Mitigation ในขั้นที่ 6
    saveSelectedTechniques('flow-8step', ['PARETO']);
    render(
      <MemoryRouter>
        <ToastProvider>
          <Step6RootCause flow={makeFlow()} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    const fishbone = screen.getByTestId<HTMLInputElement>('rc-method-FISHBONE');
    const fiveWhys = screen.getByTestId<HTMLInputElement>('rc-method-FIVE_WHYS');

    // FMEA ถูกเปิดใช้งานให้อัตโนมัติ (ไม่มี checkbox ให้ติ๊ก และแสดงแท็บ FMEA ทันที)
    expect(screen.queryByTestId('rc-method-FMEA')).toBeNull();
    expect(screen.getByTestId('rc-mandatory-fmea').textContent).toContain('FMEA (ระบบเลือกให้อัตโนมัติ)');
    expect(screen.getByTestId('rc-tab-FMEA')).toBeDefined();
    expect(screen.getByTestId('rc-output-FMEA')).toBeDefined();

    // CAR Information & CAR Team Member แสดงเหนือแท็บผลวิเคราะห์, ดึงชื่อโครงการอัตโนมัติ, คำนวณ Man-days และเพิ่มสมาชิกได้
    expect(screen.getByTestId('car-info-section')).toBeDefined();
    expect(screen.getByTestId<HTMLInputElement>('car-info-project').value).toBe('PRJ-A, PRJ-B');
    expect(screen.getByTestId<HTMLTextAreaElement>('car-info-topic').value).toBe('');
    expect(screen.getByTestId<HTMLInputElement>('car-info-issue-id').value).toBe('');
    expect(screen.getByTestId('car-info-effort').textContent).toBe('—');
    fireEvent.change(screen.getByTestId('car-info-attendees'), { target: { value: '5' } });
    fireEvent.change(screen.getByTestId('car-info-duration'), { target: { value: '60' } });
    expect(screen.getByTestId('car-info-effort').textContent).toBe('0.625');
    fireEvent.click(screen.getByTestId('car-member-add'));
    expect(screen.getByTestId('car-member-row-1')).toBeDefined();

    // เลือก Fishbone เพิ่มเติม และสลับไปแท็บ Fishbone → แสดง 1 แผนผัง SVG ต่อ 1 หมวดปัญหา (g1, g2, g3 = 3 แผนผัง)
    fireEvent.click(fishbone);
    expect(fishbone.checked).toBe(true);
    fireEvent.click(screen.getByTestId('rc-tab-FISHBONE'));
    expect(screen.getByTestId('fishbone-svg-g1')).toBeDefined();
    expect(screen.getByTestId('fishbone-svg-g2')).toBeDefined();
    expect(screen.getByTestId('fishbone-svg-g3')).toBeDefined();

    // ปรับ Zoom ได้
    fireEvent.click(screen.getByTestId('fishbone-zoom-in'));
    expect(screen.getByTestId('fishbone-zoom-value').textContent).toBe('110%');

    // เพิ่มก้างหลักสีเขียว (+ เพิ่มก้าง) และลบก้างว่างออกได้
    expect(screen.getByTestId('fishbone-diagram-g1').textContent).toContain('6 ก้าง');
    fireEvent.click(screen.getByTestId('fishbone-add-branch-g1'));
    expect(screen.getByTestId('fishbone-diagram-g1').textContent).toContain('7 ก้าง');
    fireEvent.click(screen.getByTestId('fishbone-del-branch-g1-branch-ENVIRONMENT'));
    expect(screen.getByTestId('fishbone-diagram-g1').textContent).toContain('6 ก้าง');

    // เพิ่มสาเหตุย่อยในกิ่ง MAN ของ g1 และกดวงกลมเน้นสีแดง (SVG ellipse) ได้
    fireEvent.click(screen.getByTestId('fishbone-add-g1-MAN'));
    const highlightBtns = screen.getAllByTitle('วงกลมเน้นเป็นสาเหตุราก');
    const firstBtn = highlightBtns[0];
    expect(firstBtn).toBeDefined();
    if (firstBtn) {
      fireEvent.click(firstBtn);
      expect(firstBtn.getAttribute('aria-pressed')).toBe('true');
    }

    // สลับเป็นมุมมองรายการและกลับเป็นแผนผังก้างปลาได้
    fireEvent.click(screen.getByTestId('fishbone-view-toggle'));
    expect(screen.getByTestId('fishbone-list-g1')).toBeDefined();
    fireEvent.click(screen.getByTestId('fishbone-view-toggle'));
    expect(screen.getByTestId('fishbone-svg-g1')).toBeDefined();

    // Fishbone มีตารางสรุปข้อมูลวิเคราะห์สาเหตุ (Detail Summary Table) พร้อมคอลัมน์ Action Proposal (+ Add AP)
    expect(screen.getByTestId('fishbone-summary-table')).toBeDefined();
    fireEvent.click(screen.getByTestId('fishbone-summary-add-ap-0'));
    const fbApLink = screen.getByTestId<HTMLAnchorElement>('fishbone-summary-ap-link-0-AP#01');
    expect(fbApLink.getAttribute('href')).toContain('/flows/flow-8step/action-proposals/AP%2301');
    fireEvent.click(screen.getByTestId('fishbone-summary-add'));
    expect(screen.getByTestId('fishbone-summary-row-3')).toBeDefined();

    // เปิด 5 Whys เพิ่มเติม → แสดงครบ 3 แท็บ (FMEA, Fishbone, 5 Whys)
    fireEvent.click(fiveWhys);
    expect(screen.getByTestId('rc-output-tabs')).toBeDefined();
    expect(screen.getByTestId('rc-tab-FMEA')).toBeDefined();
    expect(screen.getByTestId('rc-tab-FISHBONE')).toBeDefined();
    expect(screen.getByTestId('rc-tab-FIVE_WHYS')).toBeDefined();

    // สลับไปแท็บ 5 Whys → แสดง 5 Whys + ตารางสรุปข้อมูลพร้อมคอลัมน์ Action Proposal (รันเลขต่อจาก Fishbone เป็น AP#02 ไม่ซ้ำ)
    fireEvent.click(screen.getByTestId('rc-tab-FIVE_WHYS'));
    expect(screen.getByTestId('five-whys-waterfall')).toBeDefined();
    expect(screen.getByTestId('five-whys-summary-table')).toBeDefined();
    fireEvent.click(screen.getByTestId('five-whys-summary-add-ap-0'));
    expect(
      screen.getByTestId<HTMLAnchorElement>('five-whys-summary-ap-link-0-AP#02').getAttribute('href'),
    ).toContain('/flows/flow-8step/action-proposals/AP%2302');
    expect(screen.queryByTestId('fishbone-svg-g1')).toBeNull();
    expect(screen.getByTestId('five-whys-step-5')).toBeDefined();
    fireEvent.click(screen.getByTestId('five-whys-add-next'));
    expect(screen.getByTestId('five-whys-step-6')).toBeDefined();

    // สลับไปแท็บ FMEA (FMEA ถูกเปิดใช้งานอัตโนมัติในขั้นที่ 4 เสมอ → แสดงกลุ่ม Preventive & Mitigation และ Re-Calculate RPN)
    fireEvent.click(screen.getByTestId('rc-tab-FMEA'));
    fireEvent.click(screen.getByTestId('rc-add-FMEA'));
    expect(screen.getByTestId('fmea-grouped-table')).toBeDefined();
    expect(screen.getByTestId('fmea-head-preventive')).toBeDefined();
    expect(screen.getByTestId('fmea-recalc-rpn-0')).toBeDefined();
    fireEvent.change(screen.getByTestId('fmea-sev-0'), { target: { value: '8' } });
    fireEvent.change(screen.getByTestId('fmea-occ-0'), { target: { value: '5' } });
    fireEvent.change(screen.getByTestId('fmea-det-0'), { target: { value: '4' } });
    expect(screen.getByTestId('fmea-grouped-rpn-0').textContent).toBe('160');

    // ยกเลิก Fishbone และ 5 Whys → เหลือแท็บ FMEA อัตโนมัติ และปุ่ม "ให้ระบบสร้างทั้งหมด" ยังคงใช้งานได้
    fireEvent.click(fishbone);
    fireEvent.click(fiveWhys);
    expect(screen.getByTestId<HTMLButtonElement>('rc-generate-all').disabled).toBe(false);
    expect(screen.getByTestId('rc-output-FMEA')).toBeDefined();
  });

  it('Step 6 FMEA: ซิงก์ค่า S, O, D แบบสองทางจากขั้นที่ 4 และแสดงป้ายแจ้งเตือนการเชื่อมข้อมูล', () => {
    const flow = makeFlow();
    saveSelectedTechniques(flow.id, ['FMEA']);
    saveFmeaScores(flow.id, {
      g1: { severity: 9, occurrence: 7, detection: 4, processActivity: 'ทบทวนข้อกำหนดกับลูกค้า' },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <Step6RootCause flow={flow} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    // เปิดหน้า Step 6 มาแล้วสามารถดูแท็บ FMEA ได้ทันทีโดยไม่ต้องติ๊กเลือกกล่อง FMEA
    expect(screen.getByTestId('rc-output-FMEA')).toBeDefined();

    expect(screen.getByTestId('fmea-step4-sync-badge').textContent).toContain('เชื่อมข้อมูล S, O, E จากขั้นที่ 4');
    expect(screen.getByTestId('fmea-head-preventive')).toBeDefined();
    // ไม่สร้าง AP# ให้อัตโนมัติ ต้องให้ผู้ใช้กด + Add AP เอง
    expect(screen.queryByTestId('fmea-ap-link-0-AP#01')).toBeNull();
    fireEvent.click(screen.getByTestId('fmea-add-ap-0'));
    const apLink = screen.getByTestId<HTMLAnchorElement>('fmea-ap-link-0-AP#01');
    expect(apLink.getAttribute('href')).toContain('/flows/flow-8step/action-proposals/AP%2301');
    expect(screen.getByTestId<HTMLTextAreaElement>('fmea-activity-0').value).toBe('ทบทวนข้อกำหนดกับลูกค้า');
    expect(screen.getByTestId<HTMLSelectElement>('fmea-sev-0').value).toBe('9');
    expect(screen.getByTestId<HTMLSelectElement>('fmea-occ-0').value).toBe('7');
    expect(screen.getByTestId<HTMLSelectElement>('fmea-det-0').value).toBe('4');
    expect(screen.getByTestId('fmea-grouped-rpn-0').textContent).toBe('252');

    // แก้ค่า Process Activity และ Severity ในขั้นที่ 6 → ซิงก์กลับไปยังขั้นที่ 4 ทันที
    fireEvent.change(screen.getByTestId('fmea-activity-0'), { target: { value: 'ตรวจสอบ SRS ก่อนพัฒนา' } });
    fireEvent.change(screen.getByTestId('fmea-sev-0'), { target: { value: '6' } });
    expect(screen.getByTestId('fmea-grouped-rpn-0').textContent).toBe('168');
    expect(loadFmeaScores(flow.id).g1?.severity).toBe(6);
    expect(loadFmeaScores(flow.id).g1?.processActivity).toBe('ตรวจสอบ SRS ก่อนพัฒนา');

    // Re-Calculate RPN แยกจากค่าเริ่มต้น: ยังไม่ครบ 3 ค่า → แสดง —, เมื่อกรอกครบคำนวณ S × O × E อัตโนมัติ
    expect(screen.getByTestId('fmea-recalc-rpn-0').textContent).toBe('—');
    fireEvent.change(screen.getByTestId('fmea-recalc-sev-0'), { target: { value: '3' } });
    fireEvent.change(screen.getByTestId('fmea-recalc-occ-0'), { target: { value: '2' } });
    fireEvent.change(screen.getByTestId('fmea-recalc-det-0'), { target: { value: '4' } });
    expect(screen.getByTestId('fmea-recalc-rpn-0').textContent).toBe('24');
    // ค่าเริ่มต้นในขั้นที่ 4 ไม่ถูกกระทบจาก Re-Calculate RPN
    expect(loadFmeaScores(flow.id).g1?.severity).toBe(6);
  });

  it('Step 6 Validation & Drag-and-Drop: ผ่อนปรนให้บันทึกได้แม้กรอกไม่ครบ/ยังไม่สร้าง AP และมี drag handle สำหรับลากสลับแถว', () => {
    const flow = makeFlow();
    saveSelectedTechniques(flow.id, ['FMEA']);
    saveFmeaScores(flow.id, {
      g1: { severity: 8, occurrence: 5, detection: 4 },
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <Step6RootCause flow={flow} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );

    // FMEA เปิดใช้งานอัตโนมัติตั้งแต่แรก และเลือก Fishbone เพิ่มได้โดยไม่มีจุดเตือนบล็อกการบันทึกแม้ยังกรอกไม่ครบหรือยังไม่สร้าง AP
    expect(screen.getByTestId('rc-output-FMEA')).toBeDefined();
    expect(screen.getByTestId('fmea-drag-0')).toBeDefined();
    expect(screen.queryByTestId('rc-tab-warn-FMEA')).toBeNull();

    fireEvent.click(screen.getByTestId('rc-method-FISHBONE'));
    fireEvent.click(screen.getByTestId('rc-tab-FISHBONE'));
    expect(screen.getByTestId('rc-output-FISHBONE')).toBeDefined();
    expect(screen.queryByTestId('rc-tab-warn-FISHBONE')).toBeNull();

    // Detail Summary มี drag handle สำหรับลากสลับแถว
    expect(screen.getByTestId('fishbone-summary-drag-0')).toBeDefined();
  });
});
