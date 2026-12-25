import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import { ToastProvider } from '../../../app/toast';
import { Step2Problems } from './Step2Problems';

const saveProblemsMock = vi.fn<(...args: unknown[]) => Promise<FlowDetail>>();

vi.mock('../../../api/flowApi', () => ({
  saveProblems: (...args: unknown[]) => saveProblemsMock(...args),
}));

const flow: FlowDetail = {
  id: 'flow-1',
  code: 'CAR-2026-001',
  title: 'Packaging defects',
  level: 'PROJECT',
  scope: { level: 'PROJECT', mode: 'PROJECTS', projectCodes: ['PRJ-A'], from: null, to: null },
  technique: 'PARETO',
  alpha: 0.05,
  problems: [
    {
      id: 'P-UUID-1',
      name: 'Broken seal',
      category: 'Packaging',
      projectCode: 'PRJ-A',
      description: 'Seal is open',
      frequency: 4,
      weight: 2,
      metricValue: 1.25,
      sourceFileName: 'CAR_Data_2026.xlsx',
      sourceSheetName: 'Sheet1',
    },
    {
      id: 'P-UUID-2',
      name: 'Late delivery',
      category: 'Logistics',
      projectCode: 'PRJ-A',
      description: null,
      frequency: 3,
      weight: 3.5,
      metricValue: null,
    },
  ],
  columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight', 'metricValue'],
  groups: [],
  weights: {},
  selection: null,
  rootCause: null,
  causes: [],
  actions: [],
  actionsConfirmed: false,
  effectiveness: null,
  completedStep: 1,
  version: 1,
  createdBy: 'user-1',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  analysis: null,
  proposal: null,
  canEdit: true,
  llmAvailable: false,
};

describe('Step2Problems', () => {
  it('renders sequential numbering, 3-decimal formatting, row reordering, metric value, and preserves rows with cleared Problem name', async () => {
    saveProblemsMock.mockResolvedValue({ ...flow, version: 2 });
    const onSaved = vi.fn();

    render(
      <ToastProvider>
        <Step2Problems flow={flow} onSaved={onSaved} onNext={vi.fn()} onBack={vi.fn()} />
      </ToastProvider>,
    );

    expect(screen.getByRole('heading', { name: 'ขั้นตอนที่ 1.1 : รวบรวมปัญหา (List Problems)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Import Excel' })).toBeNull();
    expect(screen.queryByTestId('add-problem')).toBeNull();

    // Sequential row numbering 1, 2 (not internal P-UUID-1)
    expect(screen.getByTestId('p-id-0').textContent).toBe('1');
    expect(screen.getByTestId('p-id-1').textContent).toBe('2');

    // Source file badge (Excel filename + sheet vs Manual)
    expect(screen.getByTestId('p-source-0').textContent).toBe('CAR_Data_2026.xlsx (Sheet1)');
    expect(screen.getByTestId('p-source-1').textContent).toBe('Manual');

    // 3-decimal formatting on weight & metricValue
    expect(screen.getByTestId<HTMLInputElement>('p-weight-0').value).toBe('2.000');
    expect(screen.getByTestId<HTMLInputElement>('p-metricValue-0').value).toBe('1.250');

    // Column header renamed to No. and arrow buttons removed; red trash icon present
    expect(screen.getByTestId('col-id').textContent).toBe('No.');
    expect(screen.queryByTestId('p-move-up-0')).toBeNull();
    expect(screen.queryByTestId('p-move-down-0')).toBeNull();
    expect(screen.getByTestId('p-delete-0').getAttribute('aria-label')).toBe('Delete row');

    // Drag-and-drop row 0 onto row 1 -> Late delivery moves to row 0, sequential numbering stays 1, 2
    const row0 = screen.getByTestId('problem-table-row-0');
    const row1 = screen.getByTestId('problem-table-row-1');
    const dataTransfer = { effectAllowed: 'move', dropEffect: 'move', setData: vi.fn(), getData: vi.fn(() => '0') };
    fireEvent.dragStart(row0, { dataTransfer });
    fireEvent.dragOver(row1, { dataTransfer });
    fireEvent.drop(row1, { dataTransfer });
    fireEvent.dragEnd(row0, { dataTransfer });
    expect(screen.getByTestId<HTMLInputElement>('p-name-0').value).toBe('Late delivery');
    expect(screen.getByTestId<HTMLInputElement>('p-name-1').value).toBe('Broken seal');
    expect(screen.getByTestId('p-id-0').textContent).toBe('1');
    expect(screen.getByTestId('p-id-1').textContent).toBe('2');

    // Clear Problem name on row 0 -> row must NOT disappear when saving to Step 3
    fireEvent.change(screen.getByTestId('p-name-0'), { target: { value: '' } });
    fireEvent.change(screen.getByTestId('p-metricValue-0'), { target: { value: '4.5678' } });
    fireEvent.blur(screen.getByTestId('p-metricValue-0'));
    expect(screen.getByTestId<HTMLInputElement>('p-metricValue-0').value).toBe('4.568');

    fireEvent.click(screen.getByTestId('step-next'));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });

    const latestCall = saveProblemsMock.mock.calls[saveProblemsMock.mock.calls.length - 1];
    const savedProblems = latestCall?.[2] as FlowDetail['problems'];
    expect(savedProblems).toHaveLength(2);
    expect(savedProblems[0]?.id).toBe('P-UUID-2');
    expect(savedProblems[0]?.name).toBe('');
    expect(savedProblems[0]?.metricValue).toBe(4.568);
    expect(savedProblems[1]?.id).toBe('P-UUID-1');
  });
});
