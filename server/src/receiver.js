import { createHash } from 'node:crypto';
import { openSocket, encode } from './udp.js';

export class Receiver {
  constructor(recorder, protocolModule, windowSize) {
    this.recorder = recorder;
    this.protocolModule = protocolModule;
    this.windowSize = windowSize;
    this.chunks = [];
  }

  async open() {
    this.socket = await openSocket((packet, raw, rinfo) => this.onPacket(packet, rinfo.port));
    this.port = this.socket.port;
  }

  onPacket(packet, replyPort) {
    if (packet.type === 'MANIFEST') {
      if (!this.manifest) {
        this.manifest = packet.meta;
        this.protocol = this.protocolModule.createReceiver({
          windowSize: this.windowSize,
          emit: (...args) => this.recorder.emit(...args),
          deliver: (seq, chunk) => this.deliver(seq, chunk),
          sendAck: (seq, note) => this.sendAck(seq, note, this.replyPort),
        });
      }
      this.replyPort = replyPort;
      this.socket.send(encode({ type: 'MANIFEST_ACK', seq: 0 }), replyPort);
    } else if (packet.type === 'DATA' && this.protocol) {
      this.recorder.emit('receiver', 'DATA_RECV', packet.seq, `Frame ${packet.seq} arrived`, { pkt: 'DATA' });
      this.protocol.onData(packet.seq, Buffer.from(packet.payload, 'base64'));
    }
  }

  deliver(seq, chunk) {
    const { stats } = this.recorder;
    if (seq !== this.chunks.length + 1) stats.inOrder = false;
    this.chunks.push(chunk);
    stats.delivered += 1;
    this.recorder.emit('receiver', 'DELIVER', seq, `Frame ${seq} delivered in order`);
  }

  sendAck(seq, note, port) {
    const packet = encode({ type: 'ACK', seq });
    this.recorder.stats.acksSent += 1;
    this.recorder.stats.bytesOnWire += packet.length;
    this.recorder.emit('receiver', 'ACK_SEND', seq, note, { pkt: 'ACK' });
    this.socket.send(packet, port);
  }

  /** The rebuilt file and whether it matches the checksum announced in the MANIFEST. */
  result() {
    const data = Buffer.concat(this.chunks);
    const sha256 = createHash('sha256').update(data).digest('hex');
    return { data, checksumOk: this.manifest !== undefined && sha256 === this.manifest.sha256 };
  }

  close() { this.socket?.close(); }
}
