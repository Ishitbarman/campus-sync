// Pure functions that turn the event trace into what the screen shows.
import type { Protocol, TransferEvent } from '../types';

export type SenderState = 'unsent' | 'inflight' | 'lost' | 'retx' | 'acked';
export type ReceiverState = 'waiting' | 'discarded' | 'buffered' | 'delivered';

export interface Frame {
  seq: number;
  sender: SenderState;
  receiver: ReceiverState;
  resent: boolean;
}

export function frameCount(fileSize: number): number {
  const size = fileSize <= 300 * 1024 ? Math.ceil(fileSize / 10) : 16 * 1024;
  return Math.ceil(fileSize / size);
}

export function deriveState(events: TransferEvent[], totalFrames: number, protocol: Protocol) {
  const frames: Frame[] = Array.from({ length: totalFrames }, (_, i) => ({
    seq: i + 1, sender: 'unsent', receiver: 'waiting', resent: false,
  }));
  const counters = { transmissions: 0, retransmissions: 0, timeouts: 0, acks: 0, drops: 0 };
  let base = 1;

  for (const e of events) {
    if (e.base !== undefined) base = e.base;
    const frame = e.seq === null ? undefined : frames[e.seq - 1];
    if (e.kind === 'TIMEOUT') counters.timeouts += 1;
    if (e.kind === 'ACK_SEND') counters.acks += 1;
    if (e.kind === 'DROP') counters.drops += 1;
    if (e.kind === 'SEND' || e.kind === 'RETX') counters.transmissions += 1;
    if (e.kind === 'RETX') counters.retransmissions += 1;
    if (!frame) continue;

    if (e.kind === 'SEND') frame.sender = 'inflight';
    else if (e.kind === 'RETX') { frame.resent = true; if (frame.sender !== 'acked') frame.sender = 'retx'; }
    else if (e.kind === 'DROP' && e.pkt === 'DATA' && frame.sender !== 'acked') frame.sender = 'lost';
    else if (e.kind === 'ACK_RECV') {
      // A Go-Back-N ACK is cumulative: it covers every earlier frame too.
      const covered = protocol === 'gbn' ? frames.slice(0, frame.seq) : [frame];
      for (const f of covered) f.sender = 'acked';
    } else if (e.kind === 'DISCARD' && frame.receiver === 'waiting') frame.receiver = 'discarded';
    else if (e.kind === 'BUFFER') frame.receiver = 'buffered';
    else if (e.kind === 'DELIVER') frame.receiver = 'delivered';
  }
  return { frames, counters, base };
}

export interface Arrow {
  key: number;
  pkt: 'DATA' | 'ACK';
  seq: number;
  retx: boolean;
  from: number; // index of the event that sent it
  to: number | null; // index of the arrival, null while in flight
  dropped: boolean;
}

/** Pairs every packet sent with its arrival or its loss. */
export function buildArrows(events: TransferEvent[]): Arrow[] {
  const arrows: Arrow[] = [];
  const open = new Map<string, Arrow[]>();
  events.forEach((e, index) => {
    if (e.seq === null) return;
    const start = (pkt: 'DATA' | 'ACK') => {
      const arrow: Arrow = { key: e.id, pkt, seq: e.seq!, retx: e.kind === 'RETX', from: index, to: null, dropped: false };
      arrows.push(arrow);
      const key = `${pkt}:${e.seq}`;
      open.set(key, [...(open.get(key) ?? []), arrow]);
    };
    if (e.kind === 'SEND' || e.kind === 'RETX') start('DATA');
    else if (e.kind === 'ACK_SEND') start('ACK');
    else if (e.kind === 'DATA_RECV' || e.kind === 'ACK_RECV') {
      const arrow = open.get(`${e.kind === 'DATA_RECV' ? 'DATA' : 'ACK'}:${e.seq}`)?.shift();
      if (arrow) arrow.to = index;
    } else if (e.kind === 'DROP') {
      // The link drops a packet the moment it gets it, so it is the newest one sent.
      const arrow = open.get(`${e.pkt}:${e.seq}`)?.pop();
      if (arrow) { arrow.to = index; arrow.dropped = true; }
    }
  });
  return arrows;
}

/** Vertical position of each event: time ordered, with gaps squeezed so long waits stay readable. */
export function layoutY(events: TransferEvent[]): number[] {
  let y = 20;
  return events.map((e, i) => {
    const gap = i === 0 ? 0 : (e.t - events[i - 1].t) * 0.25;
    const starts = e.kind === 'SEND' || e.kind === 'RETX' || e.kind === 'ACK_SEND' || e.kind === 'TIMEOUT';
    y += Math.min(40, Math.max(gap, starts ? 16 : 0));
    return y;
  });
}
