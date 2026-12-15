import { Badge } from '@/components/ui/Badge';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui/Table';
import { visitorTypeLabel, type InsideItem } from '../reception.types';

export interface InsideListProps {
  items: InsideItem[];
  /** Current time in ms, passed in so the list stays a pure render. */
  now: number;
}

const time = (iso: string | null) => {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const isOverdue = (item: Pick<InsideItem, 'dueBackAt'>, now: number) =>
  item.dueBackAt != null && Date.parse(item.dueBackAt) < now;

/** Who holds which card, since when, when it is due back, and the current round for candidates. */
export function InsideList({ items, now }: InsideListProps) {
  return (
    <Table aria-label="Inside now">
      <TableHead>
        <TableRow>
          <TableHeaderCell>Name</TableHeaderCell>
          <TableHeaderCell>Type</TableHeaderCell>
          <TableHeaderCell>Card</TableHeaderCell>
          <TableHeaderCell>Since</TableHeaderCell>
          <TableHeaderCell>Due back</TableHeaderCell>
          <TableHeaderCell>Round</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((item) => {
          const overdue = isOverdue(item, now);
          return (
            <TableRow key={item.visitId} className={overdue ? 'bg-red-50' : undefined}>
              <TableCell className="font-medium">{item.fullName}</TableCell>
              <TableCell>{visitorTypeLabel(item.visitorType)}</TableCell>
              <TableCell className="font-mono">{item.cardCode}</TableCell>
              <TableCell>{time(item.checkedInAt)}</TableCell>
              <TableCell>
                {time(item.dueBackAt)} {overdue && <Badge tone="danger">Overdue</Badge>}
              </TableCell>
              <TableCell>{item.currentRound ?? '–'}</TableCell>
            </TableRow>
          );
        })}
        {items.length === 0 && (
          <TableRow>
            <TableCell colSpan={6} className="py-6 text-center text-slate-600">
              Nobody is inside with a card.
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
