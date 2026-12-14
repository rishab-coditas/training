import { pino, type Logger } from 'pino';

export function createLogger(level: string): Logger {
  return pino({
    level,
    // Never log credentials or personal data that may appear in request bodies or headers.
    redact: {
      paths: ['req.headers.cookie', 'req.headers.authorization', '*.password', '*.phone', '*.email', '*.qrToken'],
      censor: '[REDACTED]',
    },
  });
}
