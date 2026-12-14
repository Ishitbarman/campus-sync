// The lossy link: a UDP relay with its own socket between sender and receiver.
import { createHash } from 'node:crypto';
import { openSocket } from './udp.js';

/** Same (seed, type, seq, attempt) always gets the same fate, whichever protocol is running. */
export function randomLoss(seed, type, seq, attempt, lossPercent) {
  const hash = createHash('sha256').update(`${seed}|${type}|${seq}|${attempt}`).digest();
  return (hash.readUInt32BE(0) / 2 ** 32) * 100 < lossPercent;
}

export class LossyLink {
  constructor(recorder, { delayMs = 100, lossPercent = 0, seed = 1, loseData = [], loseAcks = [] } = {}) {
    this.recorder = recorder;
    this.delayMs = delayMs;
    this.lossPercent = lossPercent;
    this.seed = seed;
    this.targeted = { DATA: new Set(loseData), ACK: new Set(loseAcks) };
    this.attempts = new Map();
    this.timers = new Set();
    this.lastPacketAt = Date.now();
  }

  async open() {
    this.socket = await openSocket((packet, raw, rinfo) => this.relay(packet, raw, rinfo));
    this.port = this.socket.port;
  }

  connect(senderPort, receiverPort) {
    this.senderPort = senderPort;
    this.receiverPort = receiverPort;
  }

  shouldDrop(type, seq) {
    if (type !== 'DATA' && type !== 'ACK') return false; // the MANIFEST handshake is never dropped
    const key = `${type}:${seq}`;
    const attempt = (this.attempts.get(key) ?? 0) + 1;
    this.attempts.set(key, attempt);
    if (attempt === 1 && this.targeted[type].has(seq)) return true;
    return this.lossPercent > 0 && randomLoss(this.seed, type, seq, attempt, this.lossPercent);
  }

  relay(packet, raw, rinfo) {
    let target;
    if (rinfo.port === this.senderPort) target = this.receiverPort;
    else if (rinfo.port === this.receiverPort) target = this.senderPort;
    else return;
    this.lastPacketAt = Date.now();
    if (this.shouldDrop(packet.type, packet.seq)) {
      const what = packet.type === 'DATA' ? 'Frame' : 'ACK';
      this.recorder.emit('link', 'DROP', packet.seq, `${what} ${packet.seq} lost in the link`, { pkt: packet.type });
      return;
    }
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.lastPacketAt = Date.now();
      this.socket.send(raw, target);
    }, this.delayMs);
    this.timers.add(timer);
  }

  /** Resolves once nothing is in flight, so the trace is complete before the sockets close. */
  drain() {
    const quietMs = 30;
    return new Promise((resolve) => {
      const check = () => {
        if (this.timers.size === 0 && Date.now() - this.lastPacketAt >= quietMs) resolve();
        else setTimeout(check, 10);
      };
      check();
    });
  }

  close() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.socket?.close();
  }
}
