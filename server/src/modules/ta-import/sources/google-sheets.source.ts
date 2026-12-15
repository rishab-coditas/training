import { GoogleAuth } from 'google-auth-library';
import { rowsFromTable } from '../ta-import.parser';
import { SourceDisabledError, type RawRow } from '../ta-import.types';

export { SourceDisabledError };

export interface SheetsClient {
  getValues(spreadsheetId: string, range: string): Promise<unknown[][]>;
}

export interface SheetsConfig {
  enabled: boolean;
  spreadsheetId: string | null;
  range: string | null;
}

/** Reads the TA sheet through an injected client. Off by default (needs outbound internet). */
export function createGoogleSheetsSource(deps: { client: SheetsClient }) {
  return {
    async fetch(config: SheetsConfig): Promise<RawRow[]> {
      if (!config.enabled || !config.spreadsheetId || !config.range) throw new SourceDisabledError('Google Sheets');
      const values = await deps.client.getValues(config.spreadsheetId, config.range);
      const [header, ...rest] = values;
      if (!header) return [];
      return rowsFromTable(
        header.map((h) => String(h ?? '')),
        rest,
      );
    },
  };
}

/**
 * Real client: a read-only service account (GOOGLE_APPLICATION_CREDENTIALS) and the Sheets REST API.
 * Uses google-auth-library rather than the full googleapis package.
 */
export function createSheetsHttpClient(): SheetsClient {
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] });
  return {
    async getValues(spreadsheetId, range) {
      const client = await auth.getClient();
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;
      const res = await client.request<{ values?: unknown[][] }>({ url });
      return res.data.values ?? [];
    },
  };
}
