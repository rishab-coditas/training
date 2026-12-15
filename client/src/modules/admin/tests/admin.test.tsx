import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsForm } from '../components/SettingsForm';
import { CapacityPreview } from '../components/CapacityPreview';
import { UsersTable } from '../components/UsersTable';
import { CardInventory } from '../components/CardInventory';
import { AuditLogViewer } from '../components/AuditLogViewer';

afterEach(cleanup);

const settings = {
  otherVisitorBuffer: 6,
  minOtherVisitorCards: 3,
  holdBackWindowMinutes: 60,
  showUpRate: 0.85,
  noShowReleaseMinutes: 30,
  rejectReturnMinutes: 15,
  passRates: { LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 },
  timeInsideIfLeavingAfterHours: { LVL1: 1.75, LVL2: 3.5, MANAGERIAL: 5.25, HR: 6.5 },
  maxStayMinutes: { CANDIDATE: 420, VENDOR: 30, OTHER: 60 },
  officeHours: { start: '09:00', end: '19:00' },
  bookingCapMode: 'WARN',
  retentionDays: 90,
  timezone: 'Asia/Kolkata',
  googleSheets: { enabled: false, spreadsheetId: null, range: null, syncIntervalMinutes: 15 },
  watchedFolder: { enabled: false, path: null },
};

describe('R1 SettingsForm', () => {
  it('shows rates as percentages', () => {
    render(<SettingsForm initial={settings} totalCards={30} save={vi.fn()} />);
    expect(screen.getByLabelText(/show-up rate/i)).toHaveValue(85);
    expect(screen.getByLabelText(/lvl1 pass rate/i)).toHaveValue(40);
  });

  it('save is disabled until something changes, then sends only the changed key as 0–1', async () => {
    const save = vi.fn(async () => ({}));
    render(<SettingsForm initial={settings} totalCards={30} save={save} />);
    const button = screen.getByRole('button', { name: /save/i });
    expect(button).toBeDisabled();
    const rate = screen.getByLabelText(/show-up rate/i);
    await userEvent.clear(rate);
    await userEvent.type(rate, '90');
    await userEvent.click(button);
    expect(save).toHaveBeenCalledWith({ showUpRate: 0.9 });
  });

  it('validates on the client: minimum for others cannot exceed the buffer', async () => {
    const save = vi.fn();
    render(<SettingsForm initial={settings} totalCards={30} save={save} />);
    const min = screen.getByLabelText(/minimum cards for other visitors/i);
    await userEvent.clear(min);
    await userEvent.type(min, '8');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be more than the buffer/i)).toBeInTheDocument();
  });

  it('shows server field errors next to the input', async () => {
    const save = vi.fn(async () => {
      throw Object.assign(new Error('Invalid'), { status: 422, code: 'VALIDATION', fields: ['holdBackWindowMinutes'] });
    });
    render(<SettingsForm initial={settings} totalCards={30} save={save} />);
    const hold = screen.getByLabelText(/hold-back window/i);
    await userEvent.clear(hold);
    await userEvent.type(hold, '90');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(await screen.findByTestId('error-holdBackWindowMinutes')).toBeInTheDocument();
  });

  it('warns that Google Sheets needs internet', () => {
    render(<SettingsForm initial={settings} totalCards={30} save={vi.fn()} />);
    expect(screen.getByText(/needs outbound internet/i)).toBeInTheDocument();
  });
});

describe('R2 CapacityPreview', () => {
  it('matches the server maths for the defaults', () => {
    render(
      <CapacityPreview
        passRates={settings.passRates}
        timeInside={settings.timeInsideIfLeavingAfterHours}
        totalCards={30}
        otherVisitorBuffer={6}
      />,
    );
    expect(screen.getByText(/≈ 2\.98 h/)).toBeInTheDocument();
    expect(screen.getByText(/max 8 new candidates\/hour/)).toBeInTheDocument();
  });

  it('updates when everyone passes (6.5 h → 3/hour)', () => {
    render(
      <CapacityPreview
        passRates={{ LVL1: 1, LVL2: 1, MANAGERIAL: 1 }}
        timeInside={settings.timeInsideIfLeavingAfterHours}
        totalCards={30}
        otherVisitorBuffer={6}
      />,
    );
    expect(screen.getByText(/≈ 6\.50 h/)).toBeInTheDocument();
    expect(screen.getByText(/max 3 new candidates\/hour/)).toBeInTheDocument();
  });
});

describe('R3 UsersTable', () => {
  const users = [
    { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'ADMIN', active: true },
    { id: 'r1', name: 'Rita', email: 'rita@example.com', role: 'RECEPTION', active: true },
  ];

  it('cannot deactivate yourself', () => {
    render(<UsersTable users={users} currentUserId="a1" api={{ create: vi.fn(), update: vi.fn() }} />);
    const adminRow = screen.getByText('admin@example.com').closest('tr')!;
    expect(within(adminRow).getByRole('button', { name: /deactivate/i })).toBeDisabled();
  });

  it('creates a user', async () => {
    const api = { create: vi.fn(async () => ({})), update: vi.fn() };
    render(<UsersTable users={users} currentUserId="a1" api={api} />);
    await userEvent.click(screen.getByRole('button', { name: /add user/i }));
    await userEvent.type(screen.getByLabelText(/^name/i), 'Tara');
    await userEvent.type(screen.getByLabelText(/email/i), 'tara@example.com');
    await userEvent.selectOptions(screen.getByLabelText(/role/i), 'TA');
    await userEvent.type(screen.getByLabelText(/temporary password/i), 'Temp#2026pass');
    await userEvent.click(screen.getByRole('button', { name: /create/i }));
    expect(api.create).toHaveBeenCalledWith({
      name: 'Tara',
      email: 'tara@example.com',
      role: 'TA',
      password: 'Temp#2026pass',
    });
  });
});

describe('R4 CardInventory', () => {
  const cards = [
    { code: 'C-01', status: 'AVAILABLE', holder: null },
    { code: 'C-02', status: 'ISSUED', holder: { name: 'Asha', since: '2026-12-15T04:30:00Z' } },
  ];
  const counts = { total: 2, available: 1, issued: 1, lost: 0, retired: 0 };

  it('registers a range of cards', async () => {
    const api = { register: vi.fn(async () => ({})), markLost: vi.fn(), markFound: vi.fn(), retire: vi.fn() };
    render(<CardInventory cards={cards} counts={counts} api={api} />);
    await userEvent.type(screen.getByLabelText(/from/i), 'C-31');
    await userEvent.type(screen.getByLabelText(/to/i), 'C-33');
    await userEvent.click(screen.getByRole('button', { name: /register/i }));
    expect(api.register.mock.calls.map((c: any[]) => c[0].code)).toEqual(['C-31', 'C-32', 'C-33']);
  });

  it('cannot retire an issued card', () => {
    render(
      <CardInventory
        cards={cards}
        counts={counts}
        api={{ register: vi.fn(), markLost: vi.fn(), markFound: vi.fn(), retire: vi.fn() }}
      />,
    );
    const row = screen.getByText('C-02').closest('tr')!;
    expect(within(row).getByRole('button', { name: /retire/i })).toBeDisabled();
    expect(within(row).getByText('Asha')).toBeInTheDocument();
  });
});

describe('R5 AuditLogViewer', () => {
  it('queries with filters and pages by 50', async () => {
    const query = vi.fn(async () => ({ items: [], total: 120 }));
    render(<AuditLogViewer query={query} />);
    await userEvent.selectOptions(screen.getByLabelText(/action/i), 'CARD_ISSUED');
    await userEvent.click(screen.getByRole('button', { name: /apply/i }));
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'CARD_ISSUED', page: 1, pageSize: 50 }));
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
  });
});
