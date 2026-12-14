import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, SAMPLES, MAX_UPLOAD } from '../src/app.js';
import { parseAttendance } from '../src/attendance.js';

// With this seed and 10% loss, the 200 KB file (13 frames) costs GBN 8 retransmissions and SR 2.
const SEED = 4;

const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-sync-test-'));
let server;
let url;

before(async () => {
  server = createApp({ storageDir }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(storageDir, { recursive: true, force: true });
});

function post(route, fields, file, name = 'file.bin') {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  if (file) form.append('file', new Blob([file]), name);
  return fetch(url + route, { method: 'POST', body: form });
}

/** Uploads, then reads the SSE stream to the end. */
async function transfer(fields, file, name) {
  const response = await post('/api/transfers', { delayMs: 20, timeoutMs: 200, ...fields }, file, name);
  assert.equal(response.status, 202);
  const { id } = await response.json();
  const stream = await (await fetch(`${url}/api/transfers/${id}/stream`)).text();
  const summary = stream.split('\n\n').find((block) => block.startsWith('event: summary'));
  return { id, summary: JSON.parse(summary.split('data: ')[1]) };
}

test('200 KB random file at 10% loss arrives intact with both protocols, SR resends less', async () => {
  const original = randomBytes(200 * 1024);
  const results = {};
  for (const protocol of ['gbn', 'sr']) {
    const { id, summary } = await transfer({ protocol, mode: 'auto', lossPercent: 10, seed: SEED }, original);
    assert.equal(summary.checksumOk, true, protocol);
    const rebuilt = Buffer.from(await (await fetch(`${url}/api/files/${id}`)).arrayBuffer());
    assert.ok(rebuilt.equals(original), `${protocol}: rebuilt bytes differ`);
    results[protocol] = summary.retransmissions;
  }
  assert.ok(results.sr < results.gbn, `SR ${results.sr} should be less than GBN ${results.gbn}`);
});

test('attendance sample over GBN with frame 3 lost', async () => {
  const csv = fs.readFileSync(SAMPLES.attendance);
  const { id, summary } = await transfer({ kind: 'attendance', protocol: 'gbn', mode: 'demo10', loseData: '3' }, csv, 'attendance.csv');
  assert.equal(summary.frames, 10);
  assert.equal(summary.retransmissions, 4);
  const received = await (await fetch(`${url}/api/attendance/${id}`)).json();
  assert.equal(received.rows.length, 40);
  assert.equal(received.stats.defaulters, parseAttendance(csv.toString('utf8')).stats.defaulters);
  assert.ok(received.stats.defaulters > 0);

  const range = await fetch(`${url}/api/files/${id}`, { headers: { Range: 'bytes=0-9' } });
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 10);
});

test('invalid input returns 400', async () => {
  const file = Buffer.from('hello');
  const bad = [
    [{ protocol: 'tcp' }, file], [{ windowSize: 0 }, file], [{ loseData: '3,x' }, file], [{ lossPercent: 90 }, file],
    [{ delayMs: 200, timeoutMs: 100 }, file], [{ kind: 'movie' }, file], [{}, null], [{}, Buffer.alloc(0)],
  ];
  for (const [fields, body] of bad) {
    const response = await post('/api/transfers', fields, body);
    assert.equal(response.status, 400, JSON.stringify(fields));
    assert.ok((await response.json()).error);
  }
  assert.equal((await post('/api/compare', { sampleId: 'nope' })).status, 400);
  assert.equal((await post('/api/compare', { sampleId: 'attendance', losses: '0,99' })).status, 400);
});

test('a file over 5 MB returns 413', async () => {
  const response = await post('/api/transfers', {}, Buffer.alloc(MAX_UPLOAD + 1));
  assert.equal(response.status, 413);
});

test('compare returns a row per protocol and loss rate', async () => {
  const response = await post('/api/compare', { sampleId: 'attendance', losses: '0,20', seed: 3 });
  assert.equal(response.status, 200);
  const { rows } = await response.json();
  assert.deepEqual(rows.map((r) => `${r.protocol}@${r.lossPercent}`), ['gbn@0', 'sr@0', 'gbn@20', 'sr@20']);
  assert.ok(rows.every((r) => r.checksumOk));
});
