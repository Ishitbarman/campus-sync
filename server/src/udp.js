import dgram from 'node:dgram';

export const HOST = '127.0.0.1';

/** A UDP socket on an ephemeral loopback port. Safe to send on after close. */
export async function openSocket(onMessage) {
  const socket = dgram.createSocket({ type: 'udp4', recvBufferSize: 1 << 20, sendBufferSize: 1 << 20 });
  let closed = false;
  // Windows reports ICMP "port unreachable" as a socket error; it must not crash the process.
  socket.on('error', () => {});
  socket.on('message', (msg, rinfo) => {
    let packet;
    try { packet = JSON.parse(msg.toString('utf8')); } catch { return; }
    onMessage(packet, msg, rinfo);
  });
  await new Promise((resolve) => socket.bind(0, HOST, resolve));
  return {
    port: socket.address().port,
    send(buffer, port) { if (!closed) socket.send(buffer, port, HOST, () => {}); },
    close() { if (!closed) { closed = true; socket.close(); } },
  };
}

export const encode = (packet) => Buffer.from(JSON.stringify(packet));
