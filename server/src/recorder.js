import { performance } from 'node:perf_hooks';

export const MAX_EVENTS = 5000;

/** Collects the event trace and the exact counters of one transfer. */
export function createRecorder(onEvent) {
  const start = performance.now();
  let id = 0;
  const events = [];
  return {
    events,
    stats: {
      transmissions: 0, retransmissions: 0, retransmittedBytes: 0,
      bytesOnWire: 0, acksSent: 0, timeouts: 0, delivered: 0, inOrder: true,
    },
    elapsed: () => Math.round(performance.now() - start),
    emit(actor, kind, seq, note, extra = {}) {
      id += 1;
      if (events.length >= MAX_EVENTS) return;
      const event = { id, t: Math.round(performance.now() - start), actor, kind, seq, ...extra, note };
      events.push(event);
      onEvent?.(event);
    },
  };
}
