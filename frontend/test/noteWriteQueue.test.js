import assert from 'node:assert/strict';
import test from 'node:test';
import { createNoteWriteQueue } from '../src/noteWriteQueue.js';

function deferred() {
  let resolve;
  const promise = new Promise((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

test('writes for the same note run sequentially and recover after a failure', async () => {
  const enqueue = createNoteWriteQueue();
  const firstWrite = deferred();
  const firstStarted = deferred();
  const events = [];

  const first = enqueue('note-1', async () => {
    events.push('first-start');
    firstStarted.resolve();
    await firstWrite.promise;
    events.push('first-finish');
    return 'first';
  });
  const second = enqueue('note-1', async () => {
    events.push('second-start');
    return 'second';
  });
  const independent = enqueue('note-2', async () => 'independent');

  await firstStarted.promise;
  assert.deepEqual(events, ['first-start']);
  assert.equal(await independent, 'independent');

  firstWrite.resolve();
  assert.equal(await first, 'first');
  assert.equal(await second, 'second');
  assert.deepEqual(events, ['first-start', 'first-finish', 'second-start']);

  await assert.rejects(enqueue('note-1', async () => {
    throw new Error('write failed');
  }), /write failed/);
  assert.equal(await enqueue('note-1', async () => 'after-failure'), 'after-failure');
});
