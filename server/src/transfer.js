// Orchestrates transfers: framing, the ARQ session, storage, history, and a one-at-a-time queue.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSession, splitFrames } from './session.js';

export const DEFAULT_STORAGE = fileURLToPath(new URL('../storage', import.meta.url));

export function safeName(name) {
  const clean = path.basename(String(name)).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '');
  return clean.slice(-80) || 'file.bin';
}

export function createMutex() {
  let tail = Promise.resolve();
  return (task) => {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  };
}

export function createStore(dir = DEFAULT_STORAGE) {
  const receivedDir = path.join(dir, 'received');
  const eventsDir = path.join(dir, 'events');
  const indexFile = path.join(dir, 'index.json');
  fs.mkdirSync(receivedDir, { recursive: true });
  fs.mkdirSync(eventsDir, { recursive: true });

  const list = () => (fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : []);
  const eventsFile = (id) => path.join(eventsDir, `${id}.json`);
  return {
    receivedDir,
    list,
    get: (id) => list().find((r) => r.summary.id === id),
    events: (id) => (fs.existsSync(eventsFile(id)) ? JSON.parse(fs.readFileSync(eventsFile(id), 'utf8')) : []),
    save(record, events, data) {
      if (data) fs.writeFileSync(path.join(receivedDir, record.storedName), data);
      fs.writeFileSync(eventsFile(record.summary.id), JSON.stringify(events));
      fs.writeFileSync(indexFile, JSON.stringify([record, ...list()], null, 2));
    },
  };
}

export function buildSummary({ id, kind, fileName, fileSize, protocol, frames, windowSize }, result) {
  const s = result.stats;
  return {
    id, kind, fileName, fileSize, protocol, frames, windowSize,
    transmissions: s.transmissions,
    retransmissions: s.retransmissions,
    retransmittedBytes: s.retransmittedBytes,
    bytesOnWire: s.bytesOnWire,
    acksSent: s.acksSent,
    timeouts: s.timeouts,
    delivered: s.delivered,
    inOrder: s.inOrder,
    checksumOk: result.checksumOk,
    durationMs: result.durationMs,
    efficiencyPercent: s.bytesOnWire ? Math.round((fileSize / s.bytesOnWire) * 1000) / 10 : 0,
    link: result.link,
  };
}

/**
 * Jobs that are queued or running live in memory; finished ones live in the store.
 * A listener is (sseEventName, data) => void.
 */
export function createTransferManager(store, mutex = createMutex()) {
  const jobs = new Map();
  const waiting = [];
  const broadcast = (job, type, data) => { for (const listener of job.listeners) listener(type, data); };
  const announceQueue = () => waiting.forEach((job, i) => broadcast(job, 'queue', { position: i + 1 }));

  async function execute(job, buffer, options) {
    waiting.splice(waiting.indexOf(job), 1);
    announceQueue();
    broadcast(job, 'queue', { position: 0 });
    const { kind, fileName, protocol, mode, ...linkOptions } = options;
    const chunks = splitFrames(buffer, mode);
    const result = await runSession({
      ...linkOptions, chunks, protocol, kind, name: fileName,
      onEvent: (event) => { job.events.push(event); broadcast(job, 'event', event); },
    });
    const summary = buildSummary(
      { id: job.id, kind, fileName, fileSize: buffer.length, protocol, frames: chunks.length, windowSize: linkOptions.windowSize },
      result,
    );
    const record = {
      summary,
      createdAt: new Date().toISOString(),
      storedName: `${job.id}-${fileName}`,
      onceOnlyBytes: result.onceOnlyBytes,
      error: result.error,
    };
    store.save(record, job.events, result.error ? null : result.data);
    return record;
  }

  return {
    store,
    mutex,
    submit(buffer, options) {
      const job = { id: randomUUID().slice(0, 8), events: [], listeners: new Set() };
      jobs.set(job.id, job);
      waiting.push(job);
      job.done = mutex(() => execute(job, buffer, options))
        .then((record) => {
          if (record.error) broadcast(job, 'failed', { message: record.error });
          broadcast(job, 'summary', record.summary);
          return record;
        })
        .catch((err) => { broadcast(job, 'failed', { message: err.message }); })
        .finally(() => jobs.delete(job.id));
      return job.id;
    },
    job: (id) => jobs.get(id),
    queuePosition: (id) => waiting.findIndex((job) => job.id === id) + 1,
  };
}
