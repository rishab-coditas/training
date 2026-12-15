import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportUpload } from '../components/ImportUpload';
import { ImportResult } from '../components/ImportResult';
import { TodaySchedule } from '../components/TodaySchedule';
import { RoundResultControl } from '../components/RoundResultControl';
import { WalkInApprovals } from '../components/WalkInApprovals';
import { BookingPlanner } from '../components/BookingPlanner';

afterEach(cleanup);

const file = (name: string, size = 100, type = 'application/octet-stream') => {
  const f = new File(['x'.repeat(Math.min(size, 10))], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('R1 ImportUpload', () => {
  it('uploads an xlsx', async () => {
    const upload = vi.fn(async () => ({ created: 1, updated: 0, unchanged: 0, skipped: 0, errors: [], warnings: [] }));
    render(<ImportUpload upload={upload} onDone={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText(/schedule file/i), file('schedule.xlsx'));
    await userEvent.click(screen.getByRole('button', { name: /upload/i }));
    expect(upload).toHaveBeenCalledWith(expect.any(File));
  });

  it('refuses other types and files over 5 MB on the client', async () => {
    const upload = vi.fn();
    render(<ImportUpload upload={upload} onDone={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText(/schedule file/i), file('schedule.pdf'), { applyAccept: false });
    expect(screen.getByText(/only .xlsx or .csv/i)).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText(/schedule file/i), file('big.xlsx', 6 * 1024 * 1024));
    expect(screen.getByText(/5 MB/i)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
  });

  it('links to the template', () => {
    render(<ImportUpload upload={vi.fn()} onDone={vi.fn()} />);
    expect(screen.getByRole('link', { name: /download template/i })).toHaveAttribute(
      'href',
      '/api/imports/template.xlsx',
    );
  });
});

describe('R2 ImportResult', () => {
  it('shows counts, an error table and the "not imported" message', () => {
    render(
      <ImportResult
        result={{
          created: 10,
          updated: 2,
          unchanged: 5,
          skipped: 1,
          errors: [{ row: 7, field: 'email', message: 'Invalid email' }],
          warnings: [{ row: 9, message: 'Round outside office hours' }],
        }}
      />,
    );
    expect(screen.getByTestId('count-created')).toHaveTextContent('10');
    expect(screen.getByRole('cell', { name: '7' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Invalid email' })).toBeInTheDocument();
    expect(screen.getByText(/1 candidate(s)? (was|were) not imported/i)).toBeInTheDocument();
    expect(screen.getByText(/outside office hours/i)).toBeInTheDocument();
  });
});

const schedule = [
  {
    id: 'c1',
    fullName: 'Asha Rao',
    status: 'CHECKED_IN',
    rounds: [
      { id: 'r1', roundType: 'LVL1', result: 'PASS', scheduledStart: '2026-12-15T04:30:00Z' },
      { id: 'r2', roundType: 'LVL2', result: 'PENDING', scheduledStart: '2026-12-15T06:00:00Z' },
    ],
  },
  {
    id: 'c2',
    fullName: 'Ravi',
    status: 'SCHEDULED',
    rounds: [{ id: 'r5', roundType: 'LVL1', result: 'PENDING', scheduledStart: '2026-12-15T05:00:00Z' }],
  },
];

describe('R3 TodaySchedule', () => {
  it('filters by arrival', async () => {
    render(<TodaySchedule candidates={schedule} />);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: /not arrived/i }));
    expect(screen.queryByText('Asha Rao')).toBeNull();
    expect(screen.getByText('Ravi')).toBeInTheDocument();
  });

  it('shows a chip per round with its result', () => {
    render(<TodaySchedule candidates={schedule} />);
    expect(screen.getByTestId('chip-r1')).toHaveAttribute('data-result', 'PASS');
    expect(screen.getByTestId('chip-r2')).toHaveAttribute('data-result', 'PENDING');
  });
});

describe('R4 RoundResultControl', () => {
  it('is disabled when the candidate has not arrived', () => {
    render(<RoundResultControl roundId="r5" candidateCheckedIn={false} onRecord={vi.fn()} />);
    for (const name of [/pass/i, /reject/i, /hold/i]) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.getByText(/has not arrived/i)).toBeInTheDocument();
  });

  it('confirms before rejecting', async () => {
    const onRecord = vi.fn(async () => ({}));
    render(<RoundResultControl roundId="r2" candidateCheckedIn onRecord={onRecord} />);
    await userEvent.click(screen.getByRole('button', { name: /reject/i }));
    expect(screen.getByText(/asked to return their card/i)).toBeInTheDocument();
    expect(onRecord).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /confirm/i }));
    expect(onRecord).toHaveBeenCalledWith('r2', 'REJECT');
  });

  it('records PASS directly', async () => {
    const onRecord = vi.fn(async () => ({}));
    render(<RoundResultControl roundId="r2" candidateCheckedIn onRecord={onRecord} />);
    await userEvent.click(screen.getByRole('button', { name: /pass/i }));
    expect(onRecord).toHaveBeenCalledWith('r2', 'PASS');
    expect(await screen.findByText(/saved/i)).toBeInTheDocument();
  });
});

describe('R5 WalkInApprovals', () => {
  const pending = [{ id: 'cw', fullName: 'Vikram', phoneLast4: '1111', waitingMinutes: 12 }];

  it('shows only the last 4 phone digits', () => {
    render(<WalkInApprovals pending={pending} onApprove={vi.fn()} onReject={vi.fn()} />);
    expect(screen.getByText(/••••1111/)).toBeInTheDocument();
  });

  it('blocks overlapping rounds before sending', async () => {
    const onApprove = vi.fn();
    render(<WalkInApprovals pending={pending} onApprove={onApprove} onReject={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /approve/i }));
    const fill = async (i: number, type: string, start: string, end: string) => {
      await userEvent.selectOptions(screen.getAllByLabelText(/round type/i)[i], type);
      await userEvent.type(screen.getAllByLabelText(/start/i)[i], start);
      await userEvent.type(screen.getAllByLabelText(/end/i)[i], end);
    };
    await fill(0, 'LVL1', '12:00', '13:00');
    await userEvent.click(screen.getByRole('button', { name: /add round/i }));
    await fill(1, 'LVL2', '12:30', '13:30');
    await userEvent.click(screen.getByRole('button', { name: /save approval/i }));
    expect(screen.getByText(/overlap/i)).toBeInTheDocument();
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('reject needs a reason', async () => {
    const onReject = vi.fn();
    render(<WalkInApprovals pending={pending} onApprove={vi.fn()} onReject={onReject} />);
    await userEvent.click(screen.getByRole('button', { name: /^reject/i }));
    expect(screen.getByRole('button', { name: /confirm reject/i })).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/reason/i), 'No opening');
    await userEvent.click(screen.getByRole('button', { name: /confirm reject/i }));
    expect(onReject).toHaveBeenCalledWith('cw', 'No opening');
  });
});

describe('R6 BookingPlanner', () => {
  const capacity = { expectedStayHours: 2.975, maxCandidateSlotsPerHour: 8, candidateBudget: 24 };

  it('explains the capacity in plain words', () => {
    render(<BookingPlanner capacity={capacity} check={vi.fn()} />);
    expect(screen.getByText(/≈ 2\.98 h/)).toBeInTheDocument();
    expect(screen.getByText(/8 new candidates per hour/)).toBeInTheDocument();
  });

  it.each([
    ['OK', /fits/i],
    ['WARN', /above the 24-card candidate budget/i],
    ['BLOCK', /above the 24-card candidate budget/i],
  ])('shows %s', async (level, text) => {
    const check = vi.fn(async () => ({ level, peakExpected: 25, peakAt: '2026-12-15T05:45:00Z', candidateBudget: 24 }));
    render(<BookingPlanner capacity={capacity} check={check} />);
    await userEvent.type(screen.getByLabelText(/proposed arrival/i), '11:15');
    await userEvent.click(screen.getByRole('button', { name: /check/i }));
    expect(await screen.findByTestId('booking-result')).toHaveAttribute('data-level', level);
    expect(screen.getByTestId('booking-result')).toHaveTextContent(text);
  });
});
