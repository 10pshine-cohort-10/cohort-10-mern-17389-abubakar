import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import ErrorBoundary from '../src/ErrorBoundary.js';

test('error boundary renders a safe recovery screen after a child error', () => {
  const boundary = new ErrorBoundary({
    children: React.createElement('span', null, 'private child output'),
  });
  boundary.state = ErrorBoundary.getDerivedStateFromError(new Error('sensitive stack detail'));

  const markup = renderToStaticMarkup(boundary.render());
  assert.match(markup, /Something went wrong/);
  assert.match(markup, /Reload application/);
  assert.doesNotMatch(markup, /sensitive stack detail|private child output/);
});
