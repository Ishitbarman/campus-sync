const POINTS: [string, string][] = [
  [
    'Sliding window',
    'Both protocols let the sender have up to N unacknowledged frames in flight, instead of waiting for each ACK as stop-and-wait does.',
  ],
  [
    'Go-Back-N receiver',
    'Accepts only the next expected frame and discards everything else. It needs no reassembly buffer.',
  ],
  [
    'Selective Repeat receiver',
    'Keeps out-of-order frames that fall inside its window and delivers them in order once the gap is filled.',
  ],
  [
    'ACKs',
    'Go-Back-N uses cumulative ACKs: ACK n means every frame up to n arrived. Selective Repeat acknowledges each frame on its own.',
  ],
  [
    'Timers and recovery',
    'Go-Back-N keeps one timer for the oldest frame and resends the whole window. Selective Repeat keeps a timer per frame and resends only that frame.',
  ],
  [
    'Sequence numbers',
    'With m-bit sequence numbers the window can be at most 2^m − 1 for Go-Back-N and 2^(m−1) for Selective Repeat. This app uses unbounded numbers, so no wrap-around arises.',
  ],
  [
    'Trade-off',
    'Go-Back-N is simple and cheap in memory but wastes bandwidth on a lossy link. Selective Repeat saves bandwidth at the cost of buffering and more timers.',
  ],
  [
    'When it matters',
    'With little loss the two behave almost the same. The gap grows with loss rate, window size and delay.',
  ],
];

export function Theory() {
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Go-Back-N &amp; Selective Repeat</h1>
          <p className="page-subtitle">
            Protocol mechanics behind CampusSync&apos;s reliable UDP transport layer.
          </p>
        </div>
      </header>

      <div className="theory-grid">
        {POINTS.map(([title, text], index) => (
          <article key={title} className="card theory-card">
            <span className="theory-num">{String(index + 1).padStart(2, '0')}</span>
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
