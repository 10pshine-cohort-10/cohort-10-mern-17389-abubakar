import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { assertJwtSecret } from './utils/authToken.js';

const port = Number(process.env.PORT) || 4000;

async function startServer() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required. Set it in backend/.env before starting the API.');
  }

  assertJwtSecret();
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(port, '127.0.0.1', () => {
    console.log(`Notes API listening on http://127.0.0.1:${port}`);
  });
}

startServer().catch((error) => {
  console.error('Could not start the Notes API:', error.message);
  process.exitCode = 1;
});
