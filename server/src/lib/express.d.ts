import type { SessionUser } from './types';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireRole after the session token is verified. */
      user?: SessionUser;
    }
  }
}

export {};
