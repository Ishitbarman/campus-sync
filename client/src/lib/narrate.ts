import type { Protocol, TransferEvent } from '../types';

/** Produces a plain-language caption describing what just happened in the transfer. */
export function describeLatestEvent(
  events: TransferEvent[],
  protocol: Protocol,
  windowSize: number,
  totalFrames: number,
): string {
  const last = events.at(-1);
  if (!last) return 'Preparing UDP frames and opening transfer stream…';

  const seq = last.seq;
  switch (last.kind) {
    case 'SEND':
      return seq !== null
        ? `Sending frame ${seq} of ${totalFrames} over the campus link.`
        : 'Sending data frame.';
    case 'RETX': {
      if (seq === null) return 'Resending unacknowledged frame.';
      if (protocol === 'gbn') {
        const end = Math.min(totalFrames, seq + windowSize - 1);
        return end > seq
          ? `Timeout triggered: Go-Back-N is resending window frames ${seq} to ${end}.`
          : `Timeout triggered: resending frame ${seq}.`;
      }
      return `Selective Repeat is resending only frame ${seq}.`;
    }
    case 'DROP': {
      const target = last.pkt === 'ACK' ? `ACK ${seq}` : `Frame ${seq}`;
      if (protocol === 'gbn' && last.pkt === 'DATA' && seq !== null) {
        const end = Math.min(totalFrames, seq + windowSize - 1);
        return `${target} got lost in transit; Go-Back-N will resend frames ${seq} to ${end} on timeout.`;
      }
      return `${target} got lost in transit; waiting for recovery.`;
    }
    case 'DATA_RECV':
      return seq !== null
        ? `Receiver got frame ${seq}.`
        : 'Receiver got data frame.';
    case 'DISCARD':
      return seq !== null
        ? `Frame ${seq} arrived out of order — Go-Back-N discarded it.`
        : 'Out-of-order frame discarded.';
    case 'BUFFER':
      return seq !== null
        ? `Frame ${seq} arrived out of order — Selective Repeat buffered it.`
        : 'Out-of-order frame buffered.';
    case 'DELIVER':
      return seq !== null
        ? `Frame ${seq} delivered in order to the application.`
        : 'Frames delivered in order.';
    case 'ACK_SEND':
      return seq !== null ? `Receiver sent ACK ${seq}.` : 'Receiver sent ACK.';
    case 'ACK_RECV': {
      const nextBase = last.base;
      if (protocol === 'gbn') {
        return nextBase
          ? `Cumulative ACK ${seq} received — window slides to frame ${nextBase}.`
          : `Cumulative ACK ${seq} received.`;
      }
      return nextBase
        ? `ACK ${seq} received — sender window base is now ${nextBase}.`
        : `ACK ${seq} received.`;
    }
    case 'TIMEOUT':
      return seq !== null
        ? `Timer expired for frame ${seq}; initiating retransmission.`
        : 'Timer expired; initiating retransmission.';
    case 'WINDOW':
      return last.note || 'Sender window updated.';
    default:
      return last.note || 'Transfer in progress.';
  }
}
