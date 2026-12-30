import mongoose from 'mongoose';
import AppError from '../utils/AppError.js';
import logger from '../utils/logger.js';

function isDatabaseUnavailable(error) {
  const databaseErrorNames = new Set([
    'MongooseServerSelectionError',
    'MongoServerSelectionError',
    'MongoNetworkError',
    'MongoNetworkTimeoutError',
    'MongoNotConnectedError',
  ]);
  const networkErrorCodes = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
  ]);

  return databaseErrorNames.has(error.name)
    || networkErrorCodes.has(error.code)
    || (error.name === 'MongooseError' && /buffering timed out/i.test(error.message));
}

function normalizeError(error) {
  if (error.type === 'entity.parse.failed') {
    return { statusCode: 400, code: 'INVALID_JSON', message: 'Request body must be valid JSON' };
  }

  if (error.type === 'entity.too.large') {
    return { statusCode: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }

  if (error.code === 11000) {
    return { statusCode: 409, code: 'DUPLICATE_RECORD', message: 'A record with these details already exists' };
  }

  if (error instanceof mongoose.Error.ValidationError || error.name === 'ValidationError') {
    return { statusCode: 422, code: 'VALIDATION_ERROR', message: 'Please check the submitted data' };
  }

  if (error instanceof mongoose.Error.CastError || error.name === 'CastError') {
    return { statusCode: 400, code: 'INVALID_RESOURCE_ID', message: 'The requested resource ID is invalid' };
  }

  if (isDatabaseUnavailable(error)) {
    return {
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
      message: 'The service is temporarily unavailable. Please try again shortly',
    };
  }

  if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
    return { statusCode: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required' };
  }

  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.isOperational ? error.message : 'An unexpected server error occurred',
    };
  }

  const statusCode = Number(error.statusCode || error.status);
  if (statusCode >= 400 && statusCode < 500) {
    const messages = {
      400: 'The request is invalid',
      401: 'Authentication required',
      403: 'You do not have permission to perform this action',
      404: 'The requested resource was not found',
      409: 'The request conflicts with an existing record',
      413: 'Request body is too large',
      422: 'Please check the submitted data',
      429: 'Too many requests. Please try again later',
    };
    return {
      statusCode,
      code: `HTTP_${statusCode}`,
      message: messages[statusCode] || 'The request could not be completed',
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected server error occurred',
  };
}

export function notFoundHandler(_req, _res, next) {
  next(new AppError('Route not found', { statusCode: 404, code: 'NOT_FOUND' }));
}

export function createErrorHandler(loggerInstance = logger) {
  return (error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    const requestError = error instanceof Error ? error : new Error('A non-Error value was thrown');
    const normalized = normalizeError(requestError);
    const requestLogger = req.log || loggerInstance;
    const logLevel = normalized.statusCode >= 500 ? 'error' : 'warn';

    requestLogger[logLevel]({
      errorName: requestError.name || 'Error',
      errorCode: normalized.code,
      statusCode: normalized.statusCode,
    }, 'Application request failed');

    return res.status(normalized.statusCode).json({
      error: {
        code: normalized.code,
        message: normalized.message,
        requestId: req.id || null,
      },
    });
  };
}
