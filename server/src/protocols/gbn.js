// Go-Back-N. Sequence numbers are unbounded integers starting at 1.
export const MAX_STALLED_TIMEOUTS = 40;

export function createSender({ total, windowSize, timeoutMs, transmit, emit, stats, done, fail }) {
  let base = 1;
  let next = 1;
  let timer = null; // ONE timer, for the oldest unacked frame
  let stalled = 0;
  let finished = false;

  const stop = () => { clearTimeout(timer); timer = null; };
  const startTimer = () => { stop(); timer = setTimeout(onTimeout, timeoutMs); };
  const window = () => ({ base, next });

  function fill() {
    while (next < base + windowSize && next <= total) {
      transmit(next, false, { base, next: next + 1 });
      if (base === next) startTimer();
      next += 1;
    }
  }

  function onTimeout() {
    stats.timeouts += 1;
    stalled += 1;
    const last = next - 1;
    const range = last > base ? `frames ${base} to ${last}` : `frame ${base}`;
    emit('sender', 'TIMEOUT', base, `Timeout for frame ${base}: Go-Back-N resends ${range}`, window());
    if (stalled > MAX_STALLED_TIMEOUTS) { finished = true; stop(); fail('The link is too lossy: gave up'); return; }
    startTimer();
    for (let seq = base; seq <= last; seq += 1) transmit(seq, true, window());
  }

  return {
    start() {
      fill();
      emit('sender', 'WINDOW', null, `Window is ${base} to ${Math.min(base + windowSize - 1, total)}`, window());
    },
    onAck(n) {
      const fresh = !finished && n >= base && n < next;
      emit('sender', 'ACK_RECV', n, fresh ? `ACK ${n} received (cumulative)` : `Duplicate ACK ${n} ignored`, { pkt: 'ACK', ...window() });
      if (!fresh) return;
      stalled = 0;
      base = n + 1;
      stop();
      if (base < next) startTimer();
      fill();
      emit('sender', 'WINDOW', null, base > total ? 'All frames acknowledged' : `Window slides to ${base} to ${Math.min(base + windowSize - 1, total)}`, window());
      if (base > total) { finished = true; stop(); done(); }
    },
    stop,
  };
}

export function createReceiver({ deliver, sendAck, emit }) {
  let expected = 1;
  return {
    onData(seq, chunk) {
      if (seq === expected) {
        deliver(seq, chunk);
        expected += 1;
        sendAck(seq, `ACK ${seq} sent`);
        return;
      }
      emit('receiver', 'DISCARD', seq, `Frame ${seq} discarded: Go-Back-N receiver expects frame ${expected}`);
      if (expected > 1) sendAck(expected - 1, `ACK ${expected - 1} sent again (last in-order frame)`);
    },
  };
}
