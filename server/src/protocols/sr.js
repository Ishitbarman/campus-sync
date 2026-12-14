// Selective Repeat. Sequence numbers are unbounded integers starting at 1.
import { MAX_STALLED_TIMEOUTS } from './gbn.js';

export function createSender({ total, windowSize, timeoutMs, transmit, emit, stats, done, fail }) {
  let base = 1;
  let next = 1;
  let stalled = 0;
  let finished = false;
  const acked = new Set();
  const timers = new Map(); // one timer PER FRAME

  const window = () => ({ base, next });
  const stop = () => { for (const t of timers.values()) clearTimeout(t); timers.clear(); };
  const startTimer = (seq) => {
    clearTimeout(timers.get(seq));
    timers.set(seq, setTimeout(() => onTimeout(seq), timeoutMs));
  };

  function fill() {
    while (next < base + windowSize && next <= total) {
      transmit(next, false, { base, next: next + 1 });
      startTimer(next);
      next += 1;
    }
  }

  function onTimeout(seq) {
    stats.timeouts += 1;
    stalled += 1;
    emit('sender', 'TIMEOUT', seq, `Timeout for frame ${seq}: Selective Repeat resends only frame ${seq}`, window());
    if (stalled > MAX_STALLED_TIMEOUTS) { finished = true; stop(); fail('The link is too lossy: gave up'); return; }
    startTimer(seq);
    transmit(seq, true, window());
  }

  return {
    start() {
      fill();
      emit('sender', 'WINDOW', null, `Window is ${base} to ${Math.min(base + windowSize - 1, total)}`, window());
    },
    onAck(n) {
      const fresh = !finished && n >= base && n < next && !acked.has(n);
      emit('sender', 'ACK_RECV', n, fresh ? `ACK ${n} received (selective)` : `Duplicate ACK ${n} ignored`, { pkt: 'ACK', ...window() });
      if (!fresh) return;
      stalled = 0;
      acked.add(n);
      clearTimeout(timers.get(n));
      timers.delete(n);
      if (n !== base) return;
      while (acked.has(base)) base += 1;
      fill();
      emit('sender', 'WINDOW', null, base > total ? 'All frames acknowledged' : `Window slides to ${base} to ${Math.min(base + windowSize - 1, total)}`, window());
      if (base > total) { finished = true; stop(); done(); }
    },
    stop,
  };
}

export function createReceiver({ windowSize, deliver, sendAck, emit }) {
  let base = 1;
  const buffer = new Map();
  return {
    onData(seq, chunk) {
      if (seq >= base + windowSize) {
        emit('receiver', 'DISCARD', seq, `Frame ${seq} discarded: outside the receive window`);
        return;
      }
      if (seq < base || buffer.has(seq)) {
        emit('receiver', 'DISCARD', seq, `Duplicate frame ${seq} ignored, acknowledged again`);
        sendAck(seq, `ACK ${seq} sent again`);
        return;
      }
      buffer.set(seq, chunk);
      if (seq !== base) emit('receiver', 'BUFFER', seq, `Frame ${seq} buffered while waiting for frame ${base}`);
      sendAck(seq, `ACK ${seq} sent`);
      while (buffer.has(base)) {
        deliver(base, buffer.get(base));
        buffer.delete(base);
        base += 1;
      }
    },
  };
}
