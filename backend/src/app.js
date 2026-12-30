import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import activityRouter from './routes/activity.js';
import authRouter from './routes/auth.js';
import notesRouter from './routes/notes.js';
import requireAuth from './middleware/requireAuth.js';
import requestLogger from './middleware/requestLogger.js';
import logger from './utils/logger.js';

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim());

export function createApp({ loggerInstance = logger } = {}) {
  const app = express();

  app.use(requestLogger(loggerInstance));
  app.use(cors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
    credentials: true,
  }));
  app.use(express.json({ limit: '128kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/notes', requireAuth, notesRouter);
  app.use('/api/activity', requireAuth, activityRouter);

  app.use((_req, res) => {
    res.status(404).json({ message: 'Route not found' });
  });

  app.use((error, req, res, _next) => {
    const statusCode = error.type === 'entity.parse.failed'
      ? 400
      : error.type === 'entity.too.large'
        ? 413
        : error.name === 'ValidationError'
          ? 400
          : error.status >= 400 && error.status < 600
            ? error.status
            : 500;
    req.log.error({
      errorName: error.name,
      errorCode: error.code,
      statusCode,
    }, 'Application request failed');

    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'Request body must be valid JSON' });
    }

    if (error.type === 'entity.too.large') {
      return res.status(413).json({ message: 'Request body is too large' });
    }

    if (statusCode < 500) {
      return res.status(statusCode).json({ message: error.message });
    }

    return res.status(500).json({ message: 'An unexpected server error occurred' });
  });

  return app;
}

const app = createApp();

export default app;
