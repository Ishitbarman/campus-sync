// One complete run over real UDP: sender -> lossy link -> receiver.
import { createHash } from 'node:crypto';
import * as gbn from './protocols/gbn.js';
import * as sr from './protocols/sr.js';
import { LossyLink } from './link.js';
import { Sender } from './sender.js';
import { Receiver } from './receiver.js';
import { createRecorder } from './recorder.js';

export const PROTOCOLS = { gbn, sr };
export const SMALL_FILE_LIMIT = 300 * 1024;
export const FRAME_SIZE = 16 * 1024;
export const DEFAULTS = { windowSize: 4, delayMs: 100, timeoutMs: 800, lossPercent: 0, seed: 1, loseData: [], loseAcks: [] };

export function splitFrames(data, mode = 'auto') {
  const size = mode === 'demo10' && data.length <= SMALL_FILE_LIMIT ? Math.ceil(data.length / 10) : FRAME_SIZE;
  const chunks = [];
  for (let at = 0; at < data.length; at += size) chunks.push(data.subarray(at, at + size));
  return chunks;
}

export async function runSession({ chunks, protocol, name = 'data.bin', kind = 'other', onEvent, ...options }) {
  const opts = { ...DEFAULTS, ...options };
  const module = PROTOCOLS[protocol];
  if (!module) throw new Error(`Unknown protocol: ${protocol}`);

  const data = Buffer.concat(chunks);
  const meta = { name, kind, size: data.length, frames: chunks.length, sha256: createHash('sha256').update(data).digest('hex') };
  const recorder = createRecorder(onEvent);
  const link = new LossyLink(recorder, opts);
  const sender = new Sender(recorder, chunks);
  const receiver = new Receiver(recorder, module, opts.windowSize);
  let error = null;
  let durationMs = 0;
  try {
    await Promise.all([link.open(), sender.open(), receiver.open()]);
    link.connect(sender.port, receiver.port);
    await sender.sendManifest(link.port, meta);
    await sender.run(module, opts);
    durationMs = recorder.elapsed();
    await link.drain();
  } catch (err) {
    error = err.message;
    durationMs = recorder.elapsed();
  } finally {
    sender.close();
    receiver.close();
    link.close();
  }
  const result = receiver.result();
  return {
    data: result.data,
    checksumOk: !error && result.checksumOk,
    error,
    durationMs,
    stats: { ...recorder.stats, inOrder: recorder.stats.inOrder && recorder.stats.delivered === chunks.length },
    onceOnlyBytes: sender.onceOnlyBytes(),
    events: recorder.events,
    link: { delayMs: opts.delayMs, lossPercent: opts.lossPercent, seed: opts.seed, loseData: opts.loseData, loseAcks: opts.loseAcks },
  };
}
