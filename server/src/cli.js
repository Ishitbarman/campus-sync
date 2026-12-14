import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runSession, splitFrames } from './session.js';
import { buildSummary } from './transfer.js';
import { transferOptions, compareOptions } from './validate.js';
import { compare } from './compare.js';

const USAGE = `Usage:
  npm run cli -- send <file> [--protocol gbn|sr] [--lose 3,7] [--lose-acks 2] [--loss 10] [--seed 1]
                             [--window 4] [--delay 100] [--timeout 800] [--mode demo10|auto]
  npm run cli -- compare <file> [--losses 0,5,10,20] [--seed 1] [--window 4] [--mode demo10|auto]`;

const table = (headers, rows) => {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join('  ');
  return [line(headers), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n');
};

async function main() {
  const names = ['protocol', 'lose', 'lose-acks', 'loss', 'losses', 'seed', 'window', 'delay', 'timeout', 'mode'];
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(names.map((n) => [n, { type: 'string' }])),
  });
  const [command, file] = positionals;
  if (!['send', 'compare'].includes(command) || !file) throw new Error(USAGE);
  const data = fs.readFileSync(path.resolve(file));
  if (data.length === 0) throw new Error('The file is empty');
  const mode = values.mode ?? 'demo10';

  if (command === 'compare') {
    const options = compareOptions({ losses: values.losses, seed: values.seed, windowSize: values.window, mode });
    const result = await compare(data, options);
    console.log(`${path.basename(file)}: ${result.frames} frames, window ${result.windowSize}, seed ${result.seed}\n`);
    console.log(table(
      ['loss %', 'protocol', 'retx', 'retx bytes', 'bytes on wire', 'time ms', 'efficiency %', 'checksum'],
      result.rows.map((r) => [r.lossPercent, r.protocol.toUpperCase(), r.retransmissions, r.retransmittedBytes,
        r.bytesOnWire, r.durationMs, r.efficiencyPercent, r.checksumOk ? 'ok' : 'FAILED']),
    ));
    return;
  }

  const options = transferOptions({
    protocol: values.protocol, mode, windowSize: values.window, delayMs: values.delay, timeoutMs: values.timeout,
    lossPercent: values.loss, seed: values.seed, loseData: values.lose, loseAcks: values['lose-acks'],
  });
  const chunks = splitFrames(data, options.mode);
  const result = await runSession({ ...options, chunks, name: path.basename(file) });
  console.log(table(['time ms', 'who', 'event', 'what'], result.events.map((e) => [e.t, e.actor, e.kind, e.note])));
  const summary = buildSummary({
    id: 'cli', kind: options.kind, fileName: path.basename(file), fileSize: data.length,
    protocol: options.protocol, frames: chunks.length, windowSize: options.windowSize,
  }, result);
  console.log('\nSummary');
  for (const [key, value] of Object.entries(summary)) {
    console.log(`  ${key.padEnd(20)} ${typeof value === 'object' ? JSON.stringify(value) : value}`);
  }
  if (result.error) throw new Error(result.error);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
