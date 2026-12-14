import type { Summary } from '../types';

export function SummaryCard({ summary: s }: { summary: Summary }) {
  const rows: [string, string | number][] = [
    ['Protocol', s.protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'],
    ['File', `${s.fileName} (${s.fileSize.toLocaleString()} B)`],
    ['Frames / window', `${s.frames} / ${s.windowSize}`],
    ['Transmissions', s.transmissions],
    ['Retransmissions', `${s.retransmissions} (${s.retransmittedBytes.toLocaleString()} B)`],
    ['ACKs / timeouts', `${s.acksSent} / ${s.timeouts}`],
    ['Bytes on wire', s.bytesOnWire.toLocaleString()],
    ['Efficiency', `${s.efficiencyPercent}%`],
    ['Duration', `${s.durationMs} ms`],
    ['Delivered in order', s.inOrder ? 'Yes' : 'No'],
  ];

  return (
    <section className="card summary">
      <div className="card-header">
        <h2>Transfer summary</h2>
        <span className={`pill protocol-${s.protocol}`}>
          {s.protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'}
        </span>
      </div>
      <dl className="summary-list">
        {rows.map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <a className="btn-link" href={`#/inspector/${s.id}`}>
        Replay in Transfer Inspector →
      </a>
    </section>
  );
}
