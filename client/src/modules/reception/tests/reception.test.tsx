import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PoolCounter } from '../components/PoolCounter';
import { QueueList } from '../components/QueueList';
import { ScanBox } from '../components/ScanBox';
import { ReceptionConsole } from '../components/ReceptionConsole';
import { PhotoIdDialog } from '../components/PhotoIdDialog';
import { AlertsPanel } from '../components/AlertsPanel';
import { OfflineBanner } from '../components/OfflineBanner';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pool = (over = {}) => ({
  totalCards: 30,
  inUse: 24,
  physicallyAvailable: 6,
  reservedRaw: 3,
  reserved: 3,
  freeForOthers: 3,
  ...over,
});

describe('R1 PoolCounter', () => {
  it('shows the four numbers', () => {
    render(<PoolCounter state={pool()} live="open" />);
    expect(screen.getByTestId('pool-total')).toHaveTextContent('30');
    expect(screen.getByTestId('pool-in-use')).toHaveTextContent('24');
    expect(screen.getByTestId('pool-held')).toHaveTextContent('3');
    expect(screen.getByTestId('pool-free')).toHaveTextContent('3');
  });

  it('warns when nothing is free for others', () => {
    render(<PoolCounter state={pool({ freeForOthers: 0, reserved: 6 })} live="open" />);
    expect(screen.getByRole('status')).toHaveTextContent('No cards free for other visitors');
  });

  it('says all cards in use when none are physically available', () => {
    render(
      <PoolCounter state={pool({ inUse: 30, physicallyAvailable: 0, freeForOthers: 0, reserved: 0 })} live="open" />,
    );
    expect(screen.getByText('All cards in use')).toBeInTheDocument();
  });
});

const items = [
  {
    visitId: 'v1',
    fullName: 'Asha Rao',
    visitorType: 'CANDIDATE',
    priorityTier: 1,
    decision: { action: 'ISSUE' },
    waitEstimateMinutes: 0,
  },
  {
    visitId: 'v2',
    fullName: 'Vikram',
    visitorType: 'CANDIDATE',
    priorityTier: 4,
    decision: { action: 'AWAIT_APPROVAL' },
    waitEstimateMinutes: null,
  },
  {
    visitId: 'v3',
    fullName: 'Courier',
    visitorType: 'VENDOR',
    priorityTier: 3,
    decision: { action: 'WAIT' },
    waitEstimateMinutes: 15,
  },
  {
    visitId: 'v4',
    fullName: 'Neha',
    visitorType: 'CANDIDATE',
    priorityTier: 1,
    decision: { action: 'VERIFY' },
    waitEstimateMinutes: 0,
  },
];

describe('R2 QueueList', () => {
  it('shows rows in the server order with status labels', () => {
    render(<QueueList items={items} onSelect={vi.fn()} selectedId={null} />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/1.*Asha Rao.*READY/),
      expect.stringMatching(/2.*Vikram.*AWAITING TA/),
      expect.stringMatching(/3.*Courier.*WAIT ~15 min/),
      expect.stringMatching(/4.*Neha.*CHECK ID/),
    ]);
  });

  it('selects a row on click', async () => {
    const onSelect = vi.fn();
    render(<QueueList items={items} onSelect={onSelect} selectedId={null} />);
    await userEvent.click(screen.getByText('Courier'));
    expect(onSelect).toHaveBeenCalledWith('v3');
  });
});

describe('R3 ScanBox', () => {
  it('submits trimmed input on Enter and clears', async () => {
    const onScan = vi.fn();
    render(<ScanBox onScan={onScan} mode="ISSUE" onModeChange={vi.fn()} />);
    const input = screen.getByLabelText(/scan card/i);
    expect(input).toHaveFocus();
    await userEvent.keyboard('  c-07 {Enter}');
    expect(onScan).toHaveBeenCalledWith('C-07');
    expect(input).toHaveValue('');
  });

  it('ignores empty scans', async () => {
    const onScan = vi.fn();
    render(<ScanBox onScan={onScan} mode="ISSUE" onModeChange={vi.fn()} />);
    await userEvent.keyboard('{Enter}');
    expect(onScan).not.toHaveBeenCalled();
  });

  it('F2 switches mode', async () => {
    const onModeChange = vi.fn();
    render(<ScanBox onScan={vi.fn()} mode="ISSUE" onModeChange={onModeChange} />);
    await userEvent.keyboard('{F2}');
    expect(onModeChange).toHaveBeenCalledWith('RETURN');
  });
});

function consoleApi(over: Record<string, any> = {}) {
  return {
    getPool: vi.fn(async () => pool()),
    getQueue: vi.fn(async () => items),
    getInside: vi.fn(async () => []),
    getAlerts: vi.fn(async () => []),
    issueCard: vi.fn(async () => ({})),
    checkOut: vi.fn(async () => ({ overdueMinutes: 0 })),
    photoId: vi.fn(async () => ({})),
    ack: vi.fn(async () => ({})),
    ...over,
  };
}

describe('ReceptionConsole issue and return', () => {
  it('needs a selected visitor before issuing (R3)', async () => {
    const api = consoleApi();
    render(<ReceptionConsole api={api} stream={{ status: 'open' }} />);
    await screen.findByText('Asha Rao');
    await userEvent.keyboard('C-07{Enter}');
    expect(api.issueCard).not.toHaveBeenCalled();
    expect(screen.getByText('Select a visitor first')).toBeInTheDocument();
  });

  it('issues to the selected visitor (R4)', async () => {
    const api = consoleApi();
    render(<ReceptionConsole api={api} stream={{ status: 'open' }} />);
    await userEvent.click(await screen.findByText('Asha Rao'));
    await userEvent.click(screen.getByLabelText(/scan card/i));
    await userEvent.keyboard('C-07{Enter}');
    expect(api.issueCard).toHaveBeenCalledWith('v1', 'C-07', undefined);
  });

  it('offers an override with a required reason when not allowed now (R4)', async () => {
    const err = Object.assign(new Error('x'), {
      status: 409,
      code: 'NOT_ALLOWED_NOW',
      message: 'Remaining cards are held for candidates due soon',
    });
    const api = consoleApi({ issueCard: vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce({}) });
    render(<ReceptionConsole api={api} stream={{ status: 'open' }} />);
    await userEvent.click(await screen.findByText('Courier'));
    await userEvent.click(screen.getByLabelText(/scan card/i));
    await userEvent.keyboard('C-07{Enter}');
    expect(await screen.findByText(/held for candidates due soon/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /override/i }));
    const confirm = screen.getByRole('button', { name: /confirm override/i });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/reason/i), 'Urgent server delivery');
    await userEvent.click(confirm);
    expect(api.issueCard).toHaveBeenLastCalledWith('v3', 'C-07', { override: true, reason: 'Urgent server delivery' });
  });

  it('return mode shows overdue minutes (R5)', async () => {
    const api = consoleApi({ checkOut: vi.fn(async () => ({ overdueMinutes: 12 })) });
    render(<ReceptionConsole api={api} stream={{ status: 'open' }} />);
    await screen.findByText('Asha Rao');
    await userEvent.click(screen.getByLabelText(/scan card/i));
    await userEvent.keyboard('{F2}C-07{Enter}');
    expect(api.checkOut).toHaveBeenCalledWith('C-07');
    expect(await screen.findByText('C-07 returned, 12 min overdue')).toBeInTheDocument();
  });
});

describe('R6 PhotoIdDialog', () => {
  it('accepts at most 4 letters or digits and submits', async () => {
    const onSubmit = vi.fn();
    render(<PhotoIdDialog open onSubmit={onSubmit} onClose={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText(/id type/i), 'PAN');
    await userEvent.type(screen.getByLabelText(/last 4/i), '23-4F99');
    expect(screen.getByLabelText(/last 4/i)).toHaveValue('234F');
    await userEvent.click(screen.getByRole('button', { name: /verify/i }));
    expect(onSubmit).toHaveBeenCalledWith({ idType: 'PAN', idLast4: '234F' });
  });
});

describe('R7 AlertsPanel', () => {
  it('lists alerts and acknowledges them', async () => {
    const onAck = vi.fn();
    const alerts = [
      {
        id: 'n1',
        type: 'CARD_OVERDUE',
        createdAt: '2026-12-15T10:00:00Z',
        payload: { cardCode: 'C-07', overdueMinutes: 12, visitorName: 'Courier' },
      },
    ];
    render(<AlertsPanel alerts={alerts} onAck={onAck} />);
    expect(screen.getByText(/C-07.*12 min overdue/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /acknowledge/i }));
    expect(onAck).toHaveBeenCalledWith('n1');
  });
});

describe('R12 OfflineBanner', () => {
  it('appears after 30 s of reconnecting', () => {
    vi.useFakeTimers();
    const { rerender } = render(<OfflineBanner status="reconnecting" />);
    expect(screen.queryByText(/paper register/i)).toBeNull();
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByText(/connection lost — switch to the paper register/i)).toBeInTheDocument();
    rerender(<OfflineBanner status="open" />);
    expect(screen.queryByText(/paper register/i)).toBeNull();
  });
});
