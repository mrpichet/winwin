import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoSaveIndicator } from './components/AutoSaveIndicator';
import { resetAutoSaveStatus, useAutoSave } from './useAutoSave';

function Harness({
  onSave,
  debounceMs = 50,
}: {
  onSave: (value: string) => Promise<void>;
  debounceMs?: number;
}) {
  const autoSave = useAutoSave<string>({ enabled: true, debounceMs, onSave });
  return (
    <div>
      <AutoSaveIndicator />
      <button
        type="button"
        data-testid="btn-now"
        onClick={() => {
          autoSave.saveNow('immediate');
        }}
      >
        Now
      </button>
      <button
        type="button"
        data-testid="btn-type-1"
        onClick={() => {
          autoSave.scheduleDebounced('draft-1');
        }}
      >
        Type 1
      </button>
      <button
        type="button"
        data-testid="btn-type-2"
        onClick={() => {
          autoSave.scheduleDebounced('draft-2');
        }}
      >
        Type 2
      </button>
    </div>
  );
}

beforeEach(() => {
  resetAutoSaveStatus();
});

describe('useAutoSave & AutoSaveIndicator', () => {
  it('saves immediately on discrete actions and coalesces debounced edits into one call', async () => {
    const onSave = vi.fn<(val: string) => Promise<void>>().mockResolvedValue(undefined);
    render(<Harness onSave={onSave} debounceMs={40} />);

    // Discrete immediate save
    fireEvent.click(screen.getByTestId('btn-now'));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith('immediate');
      expect(screen.getByTestId('autosave-status').textContent).toContain('บันทึกอัตโนมัติแล้ว');
    });

    // Rapid debounced typing -> only latest value ('draft-2') is sent
    onSave.mockClear();
    fireEvent.click(screen.getByTestId('btn-type-1'));
    fireEvent.click(screen.getByTestId('btn-type-2'));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith('draft-2');
    });
  });

  it('shows non-blocking error indicator with working retry on save failure', async () => {
    const onSave = vi
      .fn<(val: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(undefined);

    render(<Harness onSave={onSave} />);

    fireEvent.click(screen.getByTestId('btn-now'));
    await waitFor(() => {
      expect(screen.getByTestId('autosave-status').textContent).toContain('บันทึกไม่สำเร็จ — ลองใหม่');
    });

    // Clicking the error badge retries and succeeds
    act(() => {
      fireEvent.click(screen.getByTestId('autosave-status'));
    });
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('autosave-status').textContent).toContain('บันทึกอัตโนมัติแล้ว');
    });
  });
});
