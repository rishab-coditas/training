import type { Role } from '@vr/shared';
import type { Broadcaster, LiveEvent } from './notifications.types';

const HEARTBEAT_MS = 25_000;

/** The subset of http.ServerResponse the broadcaster uses. */
export interface SseResponse {
  writeHead(status: number, headers: Record<string, string>): unknown;
  flushHeaders?(): void;
  write(chunk: string): unknown;
  on(event: 'close', fn: () => void): unknown;
}

interface Subscriber {
  res: SseResponse;
  role: Role;
  heartbeat: ReturnType<typeof setInterval>;
}

export function createSseBroadcaster(): Broadcaster & {
  subscribe(res: SseResponse, user: { id: string; role: Role }): void;
  subscriberCount(): number;
} {
  const subscribers = new Set<Subscriber>();

  return {
    subscribe(res, user) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders?.();
      res.write(': connected\n\n');
      const sub: Subscriber = {
        res,
        role: user.role,
        heartbeat: setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS),
      };
      subscribers.add(sub);
      res.on('close', () => {
        clearInterval(sub.heartbeat);
        subscribers.delete(sub);
      });
    },

    publish(event: LiveEvent, roles: readonly Role[]) {
      const frame = `event: ${event.type}\ndata: ${JSON.stringify(event.data ?? null)}\n\n`;
      for (const sub of subscribers) {
        if (sub.role === 'ADMIN' || roles.includes(sub.role)) sub.res.write(frame);
      }
    },

    subscriberCount: () => subscribers.size,
  };
}
