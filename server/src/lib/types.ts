import type { Role } from '@vr/shared';
import type { Prisma } from '../generated/prisma/client';

/** Who is doing something. Background jobs use SYSTEM_ACTOR. */
export interface Actor {
  id: string | null;
  role: Role | 'SYSTEM';
  name?: string;
}

export const SYSTEM_ACTOR: Actor = Object.freeze({ id: null, role: 'SYSTEM' }) as Actor;

/** The user attached to a request by requireRole. */
export interface SessionUser {
  id: string;
  role: Role;
  name?: string;
}

/** A Prisma interactive-transaction client. */
export type Tx = Prisma.TransactionClient;

/** Runs a function inside one database transaction. Injected so services can be unit-tested. */
export interface TxRunner {
  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

/** What services accept: TxRunner, or a test fake that just calls fn({}). */
export interface TxLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run(fn: (tx: any) => Promise<any>): Promise<any>;
}

/** Typed wrapper around TxLike.run. */
export const inTx = <T>(runner: TxLike, fn: (tx: unknown) => Promise<T>): Promise<T> => runner.run(fn) as Promise<T>;

export type { Clock } from './clock';
