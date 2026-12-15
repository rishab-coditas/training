import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KioskFlow } from '../components/KioskFlow';
import { resultMessage } from '../kiosk.messages';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const decision = (action: string) => ({ action, priorityTier: 1, reason: 'x' });

describe('R5 resultMessage', () => {
  it('ISSUE shows the token number', () => {
    expect(resultMessage(decision('ISSUE'), 0, 3)).toEqual({
      title: 'Please collect your card at reception',
      detail: 'Your token number is #3',
    });
  });

  it('WAIT with an estimate', () => {
    expect(resultMessage(decision('WAIT'), 15, 2).detail).toBe('Estimated wait: about 15 minutes. Please take a seat.');
  });

  it('WAIT without an estimate', () => {
    expect(resultMessage(decision('WAIT'), null, 2).detail).toBe('Please take a seat. Reception will call you.');
  });

  it('VERIFY and AWAIT_APPROVAL', () => {
    expect(resultMessage(decision('VERIFY'), null, 1).title).toBe('Please see reception');
    expect(resultMessage(decision('AWAIT_APPROVAL'), null, 1).detail).toMatch(/confirming your interview/i);
  });
});

function setup(checkInImpl?: (...a: any[]) => Promise<any>) {
  const api = {
    checkIn: vi.fn(
      checkInImpl ??
        (async () => ({ visit: { id: 'v1' }, decision: decision('ISSUE'), queuePosition: 4, waitEstimateMinutes: 0 })),
    ),
  };
  render(<KioskFlow api={api} />);
  return { api };
}

describe('KioskFlow', () => {
  it('starts with two choices (R1)', () => {
    setup();
    expect(screen.getByRole('button', { name: /here for an interview/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delivery|vendor|other/i })).toBeInTheDocument();
  });

  it('interview + QR scan → check-in with the token → token result (R2, R5)', async () => {
    const { api } = setup();
    await userEvent.click(screen.getByRole('button', { name: /here for an interview/i }));
    await userEvent.keyboard('eyJ2IjoxfQ.sig{Enter}');
    expect(api.checkIn).toHaveBeenCalledWith({
      channel: 'KIOSK',
      declaredPurpose: 'INTERVIEW',
      qrToken: 'eyJ2IjoxfQ.sig',
    });
    expect(await screen.findByText('Your token number is #4')).toBeInTheDocument();
  });

  it('does not show the scanned token on screen (R8)', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: /here for an interview/i }));
    await userEvent.keyboard('secret-token');
    expect(screen.queryByText(/secret-token/)).toBeNull();
  });

  it('no QR → name and phone (R3)', async () => {
    const { api } = setup();
    await userEvent.click(screen.getByRole('button', { name: /here for an interview/i }));
    await userEvent.click(screen.getByRole('button', { name: /don't have a qr/i }));
    await userEvent.type(screen.getByLabelText(/full name/i), 'Asha Rao');
    await userEvent.type(screen.getByLabelText(/mobile/i), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(api.checkIn).toHaveBeenCalledWith({
      channel: 'KIOSK',
      declaredPurpose: 'INTERVIEW',
      fullName: 'Asha Rao',
      phone: '9876543210',
    });
  });

  it('rejects a phone number that is not 10 digits (R3)', async () => {
    const { api } = setup();
    await userEvent.click(screen.getByRole('button', { name: /here for an interview/i }));
    await userEvent.click(screen.getByRole('button', { name: /don't have a qr/i }));
    await userEvent.type(screen.getByLabelText(/full name/i), 'Asha');
    await userEvent.type(screen.getByLabelText(/mobile/i), '12345');
    await userEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(api.checkIn).not.toHaveBeenCalled();
    expect(screen.getByText(/10-digit/i)).toBeInTheDocument();
  });

  it('vendor form requires a company for deliveries and shows the wait (R4, R5)', async () => {
    const { api } = setup(async () => ({
      visit: { id: 'v2' },
      decision: decision('WAIT'),
      queuePosition: 5,
      waitEstimateMinutes: 20,
    }));
    await userEvent.click(screen.getByRole('button', { name: /delivery|vendor|other/i }));
    await userEvent.type(screen.getByLabelText(/^name/i), 'Courier');
    await userEvent.selectOptions(screen.getByLabelText(/purpose/i), 'DELIVERY');
    await userEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(api.checkIn).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/company/i), 'BlueDart');
    await userEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(api.checkIn).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'KIOSK',
        declaredPurpose: 'DELIVERY',
        fullName: 'Courier',
        company: 'BlueDart',
      }),
    );
    expect(await screen.findByText(/about 20 minutes/)).toBeInTheDocument();
  });

  it('shows a friendly message on network errors, never the technical one (R7)', async () => {
    setup(async () => {
      throw Object.assign(new Error('ECONNREFUSED 10.0.0.5'), { status: 0, code: 'NETWORK' });
    });
    await userEvent.click(screen.getByRole('button', { name: /here for an interview/i }));
    await userEvent.keyboard('tok{Enter}');
    expect(await screen.findByText(/something went wrong\. please see reception/i)).toBeInTheDocument();
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull();
  });

  it('resets to Welcome 20 s after the result and clears entered values (R6)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: /here for an interview/i }));
    await user.keyboard('tok{Enter}');
    await screen.findByText(/collect your card/i);
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByRole('button', { name: /here for an interview/i })).toBeInTheDocument();
  });

  it('resets from a half-filled form after 30 s idle (R6)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: /delivery|vendor|other/i }));
    await user.type(screen.getByLabelText(/^name/i), 'Half typed');
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByRole('button', { name: /here for an interview/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /delivery|vendor|other/i }));
    expect(screen.getByLabelText(/^name/i)).toHaveValue('');
  });
});
