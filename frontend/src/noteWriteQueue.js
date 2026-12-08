export function createNoteWriteQueue() {
  const pendingWrites = new Map();

  return function enqueueNoteWrite(noteId, write) {
    const previousWrite = pendingWrites.get(noteId) || Promise.resolve();
    const currentWrite = previousWrite.catch(() => undefined).then(write);
    pendingWrites.set(noteId, currentWrite);

    return currentWrite.finally(() => {
      if (pendingWrites.get(noteId) === currentWrite) {
        pendingWrites.delete(noteId);
      }
    });
  };
}
