import { openSocket, encode } from './udp.js';

export const MANIFEST_TRIES = 5;
export const MANIFEST_TIMEOUT_MS = 1000;

export class Sender {
  constructor(recorder, chunks) {
    this.recorder = recorder;
    this.chunks = chunks;
    this.sendCounts = new Array(chunks.length + 1).fill(0);
  }

  async open() {
    this.socket = await openSocket((packet) => {
      if (packet.type === 'MANIFEST_ACK') this.onManifestAck?.();
      else if (packet.type === 'ACK') this.protocol?.onAck(packet.seq);
    });
    this.port = this.socket.port;
  }

  sendManifest(linkPort, meta) {
    this.linkPort = linkPort;
    const packet = encode({ type: 'MANIFEST', seq: 0, total: this.chunks.length, meta });
    return new Promise((resolve, reject) => {
      let tries = 0;
      const attempt = () => {
        if (tries === MANIFEST_TRIES) { reject(new Error('The server did not answer the MANIFEST')); return; }
        tries += 1;
        this.socket.send(packet, linkPort);
        this.manifestTimer = setTimeout(attempt, MANIFEST_TIMEOUT_MS);
      };
      this.onManifestAck = () => { this.onManifestAck = null; clearTimeout(this.manifestTimer); resolve(); };
      attempt();
    });
  }

  transmit(seq, isRetx, window) {
    const { stats } = this.recorder;
    const packet = encode({ type: 'DATA', seq, total: this.chunks.length, payload: this.chunks[seq - 1].toString('base64') });
    this.sendCounts[seq] += 1;
    stats.transmissions += 1;
    stats.bytesOnWire += packet.length;
    if (isRetx) {
      stats.retransmissions += 1;
      stats.retransmittedBytes += packet.length;
    }
    this.recorder.emit('sender', isRetx ? 'RETX' : 'SEND', seq, isRetx ? `Frame ${seq} retransmitted` : `Frame ${seq} sent`, { pkt: 'DATA', ...window });
    this.socket.send(packet, this.linkPort);
  }

  /** Runs one ARQ protocol until every frame is acknowledged. */
  run(protocolModule, { windowSize, timeoutMs }) {
    return new Promise((resolve, reject) => {
      this.protocol = protocolModule.createSender({
        total: this.chunks.length,
        windowSize,
        timeoutMs,
        stats: this.recorder.stats,
        emit: (...args) => this.recorder.emit(...args),
        transmit: (seq, isRetx, window) => this.transmit(seq, isRetx, window),
        done: resolve,
        fail: (message) => reject(new Error(message)),
      });
      this.protocol.start();
    });
  }

  /** Bytes of the file that got through on their first transmission. */
  onceOnlyBytes() {
    return this.chunks.reduce((sum, chunk, i) => sum + (this.sendCounts[i + 1] === 1 ? chunk.length : 0), 0);
  }

  close() {
    clearTimeout(this.manifestTimer);
    this.protocol?.stop();
    this.socket?.close();
  }
}
