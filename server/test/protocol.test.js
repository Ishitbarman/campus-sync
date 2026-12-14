import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSession } from '../src/session.js';

const chunks = Array.from({ length: 10 }, (_, i) => Buffer.alloc(100, i + 1));
const run = (protocol, extra = {}) => runSession({ chunks, protocol, delayMs: 20, timeoutMs: 200, ...extra });
const of = (r, kind) => r.events.filter((e) => e.kind === kind);
const seqs = (r, kind) => of(r, kind).map((e) => e.seq);

function assertDelivered(r) {
  assert.equal(r.error, null);
  assert.equal(r.stats.delivered, 10);
  assert.equal(r.stats.inOrder, true);
  assert.equal(r.checksumOk, true);
  assert.deepEqual(seqs(r, 'DELIVER'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
}

for (const protocol of ['gbn', 'sr']) {
  test(`${protocol}: no loss`, async () => {
    const r = await run(protocol);
    assertDelivered(r);
    assert.equal(r.stats.retransmissions, 0);
    assert.equal(r.stats.transmissions, 10);
  });
}

test('gbn: frame 3 lost resends 3,4,5,6', async () => {
  const r = await run('gbn', { loseData: [3] });
  assertDelivered(r);
  assert.equal(r.stats.retransmissions, 4);
  assert.deepEqual(seqs(r, 'RETX'), [3, 4, 5, 6]);
  assert.equal(r.stats.transmissions, 14);
  assert.equal(r.stats.timeouts, 1);
  assert.ok(of(r, 'DISCARD').length >= 2);
});

test('sr: frame 5 lost resends only frame 5 and buffers 6,7,8', async () => {
  const r = await run('sr', { loseData: [5] });
  assertDelivered(r);
  assert.equal(r.stats.retransmissions, 1);
  assert.deepEqual(seqs(r, 'RETX'), [5]);
  assert.equal(r.stats.transmissions, 11);
  assert.equal(r.stats.timeouts, 1);
  assert.deepEqual(seqs(r, 'BUFFER'), [6, 7, 8]);
});

test('gbn: frame 5 lost costs 4 retransmissions', async () => {
  const r = await run('gbn', { loseData: [5] });
  assertDelivered(r);
  assert.equal(r.stats.retransmissions, 4);
});

test('sr: frame 3 lost costs 1 retransmission', async () => {
  const r = await run('sr', { loseData: [3] });
  assertDelivered(r);
  assert.equal(r.stats.retransmissions, 1);
});

// The LAST ACK is the hard case: no later cumulative ACK can cover for it.
for (const protocol of ['gbn', 'sr']) {
  for (const ack of [4, 10]) {
    test(`${protocol}: lost ACK ${ack} still delivers everything in order`, async () => {
      const r = await run(protocol, { loseAcks: [ack] });
      assertDelivered(r);
      assert.equal(of(r, 'DROP').length, 1);
    });
  }
}
