import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { assertJwtSecret } from './utils/authToken.js';
import logger from './utils/logger.js';

const port = Number(process.env.PORT) || 4000;

async function startServer() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required. Set it in backend/.env before starting the API.');
  }

  assertJwtSecret();
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(port, '127.0.0.1', () => {
    logger.info({ port }, 'Notes API listening');
  });
}

startServer().catch((error) => {
  logger.fatal({ errorName: error.name, errorCode: error.code }, 'Could not start the Notes API');
  process.exitCode = 1;
});
