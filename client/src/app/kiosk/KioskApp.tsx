'use client';

import { api } from '@/modules/shell/api-client';
import { KioskLayout } from '@/modules/shell/components/AppLayout';
import { KioskFlow } from '@/modules/kiosk/components/KioskFlow';
import type { CheckInResponse, KioskApi } from '@/modules/kiosk/kiosk.types';

const kioskApi: KioskApi = {
  checkIn: (body) => api.post<CheckInResponse>('/visits/check-in', body),
};

export function KioskApp() {
  return (
    <KioskLayout>
      <KioskFlow api={kioskApi} />
    </KioskLayout>
  );
}
