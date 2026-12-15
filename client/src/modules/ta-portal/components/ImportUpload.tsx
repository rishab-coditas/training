'use client';

import { useId, useState, type ChangeEvent, type FormEvent } from 'react';
import type { ImportResultData } from '../types';
import { errorMessage } from '../format';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.xlsx', '.csv'];

export interface ImportUploadProps {
  upload: (file: File) => Promise<ImportResultData>;
  onDone: (result: ImportResultData) => void;
}

/** Client-side checks before the server sees the file: type and size. */
export function checkImportFile(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return 'Only .xlsx or .csv files can be imported.';
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return 'The file is larger than 5 MB. Split it and upload the parts.';
  }
  return null;
}

export function ImportUpload({ upload, onDone }: ImportUploadProps) {
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    if (!picked) {
      setFile(null);
      setError(null);
      return;
    }
    const problem = checkImportFile(picked);
    setError(problem);
    setFile(problem ? null : picked);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const result = await upload(file);
      onDone(result);
    } catch (err) {
      setError(errorMessage(err, 'Upload failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="text-sm font-medium">
          Schedule file
        </label>
        <input
          id={inputId}
          type="file"
          accept=".xlsx,.csv"
          onChange={onChange}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className="text-sm file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5"
        />
      </div>
      {error && (
        <p id={`${inputId}-error`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={!file || busy}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? 'Uploading…' : 'Upload'}
        </button>
        <a href="/api/imports/template.xlsx" className="text-sm text-blue-700 underline">
          Download template
        </a>
      </div>
    </form>
  );
}
