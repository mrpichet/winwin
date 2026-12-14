import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FlowDetail } from '../../../api/flowTypes';
import { Step2Problems } from './Step2Problems';

const flow: FlowDetail = {
  id: 'flow-1',
  code: 'CAR-2026-001',
  title: 'Packaging defects',
  level: 'PROJECT',
  scope: { level: 'PROJECT', mode: 'PROJECTS', projectCodes: ['PRJ-A'], from: null, to: null },
  technique: 'PARETO',
  alpha: 0.05,
  problems: [{
    id: 'P-1',
    name: 'Broken seal',
    category: 'Packaging',
    projectCode: 'PRJ-A',
    description: 'Seal is open',
    frequency: 4,
    weight: 2,
  }],
  columnOrder: ['id', 'name', 'category', 'projectCode', 'description', 'frequency', 'weight'],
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
  it('does not render Import Excel or Add Problem controls on Step 2', () => {
    render(<Step2Problems flow={flow} onSaved={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByTestId('step2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Import Excel' })).toBeNull();
    expect(screen.queryByTestId('add-problem')).toBeNull();
  });
});
