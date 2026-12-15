import type { ImportResultData } from '../types';

export interface ImportResultProps {
  result: ImportResultData;
}

const COUNTS = [
  ['created', 'Created'],
  ['updated', 'Updated'],
  ['unchanged', 'Unchanged'],
  ['skipped', 'Skipped'],
] as const;

export function ImportResult({ result }: ImportResultProps) {
  // Errors are per sheet row; the server skips every candidate that has one.
  // Without a candidate key on the error, distinct rows is the best count available.
  const notImported = new Set(result.errors.map((e) => e.row)).size;

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COUNTS.map(([key, label]) => (
          <div key={key} className="rounded bg-slate-50 p-3">
            <dt className="text-xs uppercase text-slate-500">{label}</dt>
            <dd data-testid={`count-${key}`} className="text-2xl font-semibold">
              {result[key]}
            </dd>
          </div>
        ))}
      </dl>

      {result.errors.length > 0 && (
        <div className="flex flex-col gap-2">
          <p role="alert" className="font-medium text-red-700">
            {notImported === 1
              ? '1 candidate was not imported — fix the rows below and upload again'
              : `${notImported} candidates were not imported — fix the rows below and upload again`}
          </p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="py-1 pr-4">Row</th>
                <th className="py-1 pr-4">Field</th>
                <th className="py-1">Message</th>
              </tr>
            </thead>
            <tbody>
              {result.errors.map((e, i) => (
                <tr key={`${e.row}-${e.field}-${i}`} className="border-b border-slate-100">
                  <td className="py-1 pr-4">{e.row}</td>
                  <td className="py-1 pr-4">{e.field}</td>
                  <td className="py-1">{e.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.warnings.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium text-amber-800">Warnings</h3>
          <ul className="list-disc pl-5 text-sm text-amber-900">
            {result.warnings.map((w, i) => (
              <li key={`${w.row}-${i}`}>
                Row {w.row}: {w.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
