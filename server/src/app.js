import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, createTransferManager, safeName } from './transfer.js';
import { transferOptions, compareOptions, BadRequest } from './validate.js';
import { parseAttendance } from './attendance.js';
import { compare } from './compare.js';
import { PRESETS } from './presets.js';

export const MAX_UPLOAD = 5 * 1024 * 1024;
const root = fileURLToPath(new URL('../..', import.meta.url));
export const SAMPLES = {
  attendance: path.join(root, 'samples', 'attendance_10_frames.csv'),
  lecture: path.join(root, 'samples', 'lecture_demo.mp4'),
};
const INLINE_TYPES = new Set(['.csv', '.mp4', '.webm', '.pdf', '.png', '.jpg', '.jpeg', '.txt']);

function openStream(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  return (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function createApp({ storageDir } = {}) {
  const store = createStore(storageDir);
  const manager = createTransferManager(store);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD, files: 1 } }).single('file');
  const comparisons = new Map(); // runId -> { listeners, events }
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.post('/api/transfers', upload, (req, res) => {
    if (!req.file) throw new BadRequest('Attach a file in the "file" field');
    if (req.file.size === 0) throw new BadRequest('The file is empty');
    const options = transferOptions(req.body);
    const id = manager.submit(req.file.buffer, { ...options, fileName: safeName(req.file.originalname) });
    res.status(202).json({ id });
  });

  app.get('/api/transfers', (req, res) => {
    res.json(store.list().map((r) => ({ ...r.summary, createdAt: r.createdAt, onceOnlyBytes: r.onceOnlyBytes, error: r.error })));
  });

  app.get('/api/transfers/:id', (req, res) => {
    const job = manager.job(req.params.id);
    if (job) return res.json({ summary: null, events: job.events, queuePosition: manager.queuePosition(job.id) });
    const record = store.get(req.params.id);
    if (!record) return res.status(404).json({ error: 'No such transfer' });
    res.json({ summary: record.summary, events: store.events(req.params.id) });
  });

  app.get('/api/transfers/:id/stream', (req, res) => {
    const job = manager.job(req.params.id);
    const record = job ? null : store.get(req.params.id);
    if (!job && !record) return res.status(404).json({ error: 'No such transfer' });
    const send = openStream(res);
    if (record) {
      for (const event of store.events(req.params.id)) send('event', event);
      if (record.error) send('failed', { message: record.error });
      send('summary', record.summary);
      return res.end();
    }
    for (const event of job.events) send('event', event);
    send('queue', { position: manager.queuePosition(job.id) });
    const listener = (type, data) => {
      send(type, data);
      if (type === 'summary') res.end();
    };
    job.listeners.add(listener);
    req.on('close', () => job.listeners.delete(listener));
  });

  // Only files that passed the checksum are ever served.
  const verified = (req, res) => {
    const record = store.get(req.params.id);
    if (!record?.summary.checksumOk) {
      res.status(404).json({ error: 'No verified file for this transfer' });
      return null;
    }
    return record;
  };

  app.get('/api/files/:id', (req, res) => {
    const record = verified(req, res);
    if (!record) return;
    res.set('X-Content-Type-Options', 'nosniff');
    if (!INLINE_TYPES.has(path.extname(record.storedName).toLowerCase())) res.attachment(record.summary.fileName);
    res.sendFile(record.storedName, { root: store.receivedDir }); // handles Content-Type and Range
  });

  app.get('/api/attendance/:id', (req, res) => {
    const record = verified(req, res);
    if (!record) return;
    const text = fs.readFileSync(path.join(store.receivedDir, record.storedName), 'utf8');
    try {
      res.json(parseAttendance(text));
    } catch (err) {
      throw new BadRequest(err.message);
    }
  });

  const comparison = (runId) => {
    if (!comparisons.has(runId)) comparisons.set(runId, { listeners: new Set(), events: [] });
    return comparisons.get(runId);
  };

  app.get('/api/compare/:runId/stream', (req, res) => {
    const run = comparison(req.params.runId);
    const send = openStream(res);
    for (const [type, data] of run.events) send(type, data);
    run.listeners.add(send);
    req.on('close', () => run.listeners.delete(send));
  });

  app.post('/api/compare', upload, async (req, res, next) => {
    try {
      const body = req.body ?? {};
      let buffer = req.file?.buffer;
      if (!buffer) {
        const sample = Object.hasOwn(SAMPLES, body.sampleId) ? SAMPLES[body.sampleId] : null;
        if (!sample || !fs.existsSync(sample)) throw new BadRequest('Attach a file or give a sampleId: attendance or lecture');
        buffer = fs.readFileSync(sample);
      }
      if (buffer.length === 0) throw new BadRequest('The file is empty');
      const options = compareOptions(body);
      const runId = String(body.runId || Math.random().toString(36).slice(2, 10));
      const run = comparison(runId);
      const publish = (type, data) => {
        run.events.push([type, data]);
        for (const send of run.listeners) send(type, data);
      };
      const result = await manager.mutex(() => compare(buffer, options, (p) => publish('progress', p)));
      publish('result', result);
      setTimeout(() => comparisons.delete(runId), 60_000).unref();
      res.json({ runId, ...result });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/presets', (req, res) => res.json(PRESETS));

  app.get('/api/samples/:id', (req, res) => {
    const file = Object.hasOwn(SAMPLES, req.params.id) ? SAMPLES[req.params.id] : null;
    if (!file || !fs.existsSync(file)) return res.status(404).json({ error: 'That sample file is not there' });
    res.sendFile(file);
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route' }));
  app.use(express.static(path.join(root, 'client', 'dist')));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof multer.MulterError) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400).json({ error: tooBig ? 'The file is larger than 5 MB' : err.message });
    }
    const status = err.status ?? 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Server error' : err.message });
  });

  return app;
}
