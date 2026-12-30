import { randomUUID } from 'node:crypto';

const knownRoutes = new Set([
  '/api/health',
  '/api/auth/signup',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/notes',
  '/api/activity',
]);

function requestRoute(req) {
  const path = req.originalUrl.split('?', 1)[0];
  if (knownRoutes.has(path)) return path;
  if (/^\/api\/notes\/[a-f\d]{24}$/i.test(path)) return '/api/notes/:id';
  if (path === '/') return '/';
  return 'unmatched';
}

export default function requestLogger(logger) {
  return (req, res, next) => {
    const requestId = randomUUID();
    const startedAt = process.hrtime.bigint();

    req.id = requestId;
    req.log = logger.child({ requestId, method: req.method });
    res.setHeader('X-Request-Id', requestId);
    req.log.debug('HTTP request started');

    res.once('finish', () => {
      const responseTimeMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';

      req.log[level]({
        route: requestRoute(req),
        statusCode: res.statusCode,
        responseTimeMs: Number(responseTimeMs.toFixed(2)),
      }, 'HTTP request completed');
    });

    next();
  };
}
