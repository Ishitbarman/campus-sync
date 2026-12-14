import type { CompareResult, CompareRow } from '../types';

const sum = (rows: CompareRow[], key: 'retransmissions' | 'retransmittedBytes' | 'durationMs') =>
  rows.reduce((total, row) => total + row[key], 0);

/** One paragraph written from the measured numbers. */
export function conclusion({ rows, frames, windowSize }: CompareResult): string {
  const gbn = rows.filter((r) => r.protocol === 'gbn');
  const sr = rows.filter((r) => r.protocol === 'sr');
  const gbnRetx = sum(gbn, 'retransmissions');
  const srRetx = sum(sr, 'retransmissions');
  const rates = gbn.map((r) => `${r.lossPercent}%`).join(', ');
  const parts = [`Over ${frames} frames with window ${windowSize} at loss rates ${rates}, Go-Back-N made ${gbnRetx} retransmissions (${sum(gbn, 'retransmittedBytes')} bytes) and Selective Repeat made ${srRetx} (${sum(sr, 'retransmittedBytes')} bytes).`];

  if (gbnRetx === 0 && srRetx === 0) parts.push('No frame had to be resent, so this run cannot tell the two apart. Try another seed, more frames or a higher loss rate.');
  else if (srRetx < gbnRetx) parts.push(`Selective Repeat resent ${gbnRetx - srRetx} fewer frames, because it resends only what timed out while Go-Back-N resends the whole window.`);
  else if (srRetx > gbnRetx) parts.push('Here Go-Back-N resent less. This happens when ACKs are lost: a later cumulative ACK covers for them, while Selective Repeat must resend the unacknowledged frame.');
  else parts.push('Both resent the same number of frames in this run.');

  const worst = Math.max(...rows.map((r) => r.lossPercent));
  const g = gbn.find((r) => r.lossPercent === worst);
  const s = sr.find((r) => r.lossPercent === worst);
  if (g && s) {
    const diff = g.durationMs - s.durationMs;
    const time = Math.abs(diff) < 50 ? 'the two took about the same time' : `${diff > 0 ? 'Selective Repeat' : 'Go-Back-N'} finished ${Math.abs(diff)} ms sooner`;
    parts.push(`At the highest loss rate (${worst}%), ${time}; efficiency was ${g.efficiencyPercent}% for Go-Back-N and ${s.efficiencyPercent}% for Selective Repeat.`);
  }
  if (rows.some((r) => !r.checksumOk)) parts.push('At least one run failed its checksum, so treat those rows with caution.');
  return parts.join(' ');
}
