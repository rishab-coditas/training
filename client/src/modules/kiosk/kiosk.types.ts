/** What the visitor says they are here for. The server's sheet lookup can override it. */
export type DeclaredPurpose = 'INTERVIEW' | 'DELIVERY' | 'VENDOR_WORK' | 'OTHER';

/** Body of `POST /api/visits/check-in`. */
export interface CheckInRequest {
  channel: 'KIOSK' | 'RECEPTION';
  declaredPurpose: DeclaredPurpose;
  qrToken?: string;
  fullName?: string;
  phone?: string;
  company?: string;
  hostName?: string;
}

/** Response of `POST /api/visits/check-in`. Wire types stay loose (`string`) on purpose. */
export interface CheckInResponse {
  visit: { id: string };
  decision: { action: string; priorityTier?: number; reason?: string };
  queuePosition: number | null;
  waitEstimateMinutes: number | null;
}

export interface KioskApi {
  checkIn: (body: CheckInRequest) => Promise<CheckInResponse>;
}
