import pino from 'pino';

const redactedFields = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  'password',
  'passwordHash',
  'accessToken',
  'refreshToken',
  'token',
  'jwt',
  'secret',
  'cookie',
  'authorization',
  'title',
  'tags',
  'email',
  'body',
  'req.body',
  'content',
  'noteContent',
  '*.password',
  '*.passwordHash',
  '*.accessToken',
  '*.refreshToken',
  '*.token',
  '*.jwt',
  '*.secret',
  '*.cookie',
  '*.authorization',
  '*.title',
  '*.tags',
  '*.email',
  '*.content',
  '*.noteContent',
];

export function createLogger({
  level = process.env.LOG_LEVEL || 'info',
  destination = process.stdout,
} = {}) {
  return pino({
    level,
    base: { service: 'notes-api' },
    redact: {
      paths: redactedFields,
      censor: '[REDACTED]',
    },
  }, destination);
}

const logger = createLogger();

export default logger;
