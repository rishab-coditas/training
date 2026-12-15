import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import type { Logger } from 'pino';
import type { ApiErrorBody } from '@vr/shared';

/**
 * Base class for every domain error. Each module's errors extend it with their own
 * status and code (see docs/architecture/ARCHITECTURE.md "HTTP error contract").
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: string[],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(403, 'FORBIDDEN', message);
  }
}

const body = (code: string, message: string, fields?: string[]): ApiErrorBody => ({
  error: fields ? { code, message, fields } : { code, message },
});

/** 404 for any /api route no module handled. */
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(body('NOT_FOUND', 'No such endpoint'));
};

/** Maps errors to the shared error body. Unknown errors never leak details to the client. */
export function errorHandler(logger: Pick<Logger, 'error'>): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (err instanceof AppError) {
      res.status(err.status).json(body(err.code, err.message, err.fields));
      return;
    }
    if (err instanceof ZodError) {
      const fields = [...new Set(err.issues.map((i) => i.path.join('.')))];
      res.status(422).json(body('VALIDATION', 'Some fields are invalid', fields));
      return;
    }
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json(body('BAD_JSON', 'Request body is not valid JSON'));
      return;
    }
    if (err?.type === 'entity.too.large') {
      res.status(413).json(body('PAYLOAD_TOO_LARGE', 'Request body is too large'));
      return;
    }
    logger.error({ err }, 'Unhandled error');
    res.status(500).json(body('INTERNAL', 'Something went wrong'));
  };
}
