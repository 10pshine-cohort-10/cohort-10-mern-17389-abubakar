import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import activityRouter from './routes/activity.js';
import authRouter from './routes/auth.js';
import notesRouter from './routes/notes.js';
import profileRouter from './routes/profile.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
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
  app.use('/api/profile', requireAuth, profileRouter);

  app.use(notFoundHandler);
  app.use(createErrorHandler(loggerInstance));

  return app;
}

const app = createApp();

export default app;
