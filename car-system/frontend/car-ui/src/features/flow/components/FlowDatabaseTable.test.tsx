import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowListItem } from '../../../api/flowTypes';
import { FlowDatabaseTable } from './FlowDatabaseTable';

function makeItem(overrides: Partial<FlowListItem> = {}): FlowListItem {
  return {
    id: 'flow-1',
    code: 'FLOW-2026-0001',
    title: 'Sample CAR',
    level: 'PROJECT',
    scopeLabel: 'โครงการ PRJ-ALPHA',
    product: 'ERP Core',
    completedStep: 6,
    updatedAt: '2026-12-24T00:00:00Z',
    version: 1,
    canEdit: true,
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('FlowDatabaseTable Product binding across all 3 CAR databases', () => {
  it('displays product from API response and falls back to — when null or empty across Organization, Project, and Product & Service', () => {
    const items: FlowListItem[] = [
      makeItem({ id: 'flow-with-product', product: 'WIS-FWD' }),
      makeItem({ id: 'flow-null-product', product: null }),
      makeItem({ id: 'flow-blank-product', product: '   ' }),
    ];

    for (const category of ['organization', 'project', 'product_service'] as const) {
      const { unmount } = render(
        <MemoryRouter>
          <FlowDatabaseTable
            items={items}
            category={category}
            caption={`Test ${category}`}
            onRequestDelete={vi.fn()}
          />
        </MemoryRouter>,
      );

      expect(screen.getByTestId('car-product-flow-with-product').textContent).toBe('WIS-FWD');
      expect(screen.getByTestId('car-product-flow-with-product').className).not.toContain('muted');

      expect(screen.getByTestId('car-product-flow-null-product').textContent).toBe('—');
      expect(screen.getByTestId('car-product-flow-null-product').className).toContain('muted');

      expect(screen.getByTestId('car-product-flow-blank-product').textContent).toBe('—');
      expect(screen.getByTestId('car-product-flow-blank-product').className).toContain('muted');

      if (category === 'product_service') {
        expect(screen.getAllByText('CAR Meeting Date').length).toBe(3);
        expect(screen.getAllByText('Category').length).toBe(3);
        expect(screen.queryByText('Project Duration')).toBeNull();
      } else {
        expect(screen.getAllByText('Project Duration').length).toBe(3);
      }

      unmount();
    }
  });
});
