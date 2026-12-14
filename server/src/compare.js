// Runs the same file through both protocols at several loss rates.
import { runSession, splitFrames } from './session.js';

export const COMPARE_TIMING = { delayMs: 20, timeoutMs: 200 };

export async function compare(buffer, { losses, seed, windowSize, mode }, onProgress) {
  const chunks = splitFrames(buffer, mode);
  const rows = [];
  const total = losses.length * 2;
  for (const lossPercent of losses) {
    for (const protocol of ['gbn', 'sr']) {
      const r = await runSession({ ...COMPARE_TIMING, chunks, protocol, seed, windowSize, lossPercent });
      const s = r.stats;
      rows.push({
        protocol,
        lossPercent,
        retransmissions: s.retransmissions,
        retransmittedBytes: s.retransmittedBytes,
        bytesOnWire: s.bytesOnWire,
        durationMs: r.durationMs,
        efficiencyPercent: s.bytesOnWire ? Math.round((buffer.length / s.bytesOnWire) * 1000) / 10 : 0,
        checksumOk: r.checksumOk,
      });
      onProgress?.({ done: rows.length, total, row: rows.at(-1) });
    }
  }
  return { fileSize: buffer.length, frames: chunks.length, windowSize, seed, rows };
}
