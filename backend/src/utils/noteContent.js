import sanitizeHtml from 'sanitize-html';
import AppError from './AppError.js';

export const MAX_NOTE_CONTENT_LENGTH = 100000;

const richTextOptions = {
  allowedTags: [
    'a',
    'br',
    'em',
    'h1',
    'h2',
    'h3',
    'li',
    'ol',
    'p',
    'strong',
    'u',
    'ul',
  ],
  allowedAttributes: {
    a: ['href', 'rel'],
    h1: ['style'],
    h2: ['style'],
    h3: ['style'],
    p: ['style'],
  },
  allowedStyles: {
    '*': {
      'text-align': [/^(left|center|right|justify)$/],
    },
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }, true),
  },
};

export function sanitizeNoteContent(content) {
  const sanitized = sanitizeHtml(content, richTextOptions).trim();
  if (sanitized.length > MAX_NOTE_CONTENT_LENGTH) {
    throw new AppError('Content must be 100,000 characters or fewer', {
      statusCode: 400,
      code: 'INVALID_INPUT',
    });
  }
  return sanitized;
}
