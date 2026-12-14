import type { Frame } from '../lib/replay';

const LEGEND = [
  ['unsent', 'Waiting'],
  ['inflight', 'In flight'],
  ['lost', 'Lost'],
  ['retx', 'Resent'],
  ['acked', 'Acked'],
  ['buffered', 'Buffered'],
  ['delivered', 'Delivered'],
  ['discarded', 'Discarded'],
] as const;

const SENDER_STATES: Record<string, string> = {
  unsent: 'Waiting',
  inflight: 'In flight',
  lost: 'Lost',
  retx: 'Resent',
  acked: 'Acknowledged',
};

const RECEIVER_STATES: Record<string, string> = {
  waiting: 'Waiting',
  discarded: 'Discarded',
  buffered: 'Buffered',
  delivered: 'Delivered',
};

/** Sender row (with sliding window bracket) and receiver-buffer row, one cell per frame. */
export function WindowStrip({ frames, base, windowSize }: { frames: Frame[]; base: number; windowSize: number }) {
  const last = Math.min(base + windowSize - 1, frames.length);
  const windowFrames = frames.filter((f) => f.seq >= base && f.seq <= last);

  const edge = (seq: number) =>
    seq < base || seq > last ? '' : ` in-window${seq === base ? ' window-start' : ''}${seq === last ? ' window-end' : ''}`;

  return (
    <div className="strip">
      <div className="strip-scroll">
        <div className="strip-row">
          <span className="strip-label">Sender window</span>
          <div className="strip-cells" role="list" aria-label="Sender window frames">
            {frames.map((f) => (
              <span key={f.seq} className={`slot${edge(f.seq)}`}>
                <span
                  className={`cell ${f.sender}${f.resent ? ' resent' : ''}`}
                  title={`Frame ${f.seq}: ${SENDER_STATES[f.sender] || f.sender}${f.resent ? ' (was resent)' : ''}`}
                  role="listitem"
                >
                  {f.seq}
                </span>
              </span>
            ))}
          </div>
        </div>
        <div className="strip-row">
          <span className="strip-label">Receiver buffer</span>
          <div className="strip-cells" role="list" aria-label="Receiver buffer frames">
            {frames.map((f) => (
              <span key={f.seq} className="slot">
                <span
                  className={`cell ${f.receiver}`}
                  title={`Frame ${f.seq}: ${RECEIVER_STATES[f.receiver] || f.receiver}`}
                  role="listitem"
                >
                  {f.seq}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="legend" role="list" aria-label="Frame state legend">
        {LEGEND.map(([state, label]) => (
          <span key={state} role="listitem">
            <i className={`swatch ${state}`} />
            {label}
          </span>
        ))}
        <span className="legend-window">
          <i className="swatch window-key" />
          Window [{base}–{last}]
        </span>
        <span className="legend-dot-hint">
          <i className="dot-sample" />
          Was resent
        </span>
        {windowFrames.length > 0 && (
          <span className="legend-summary">
            <strong>{windowFrames.length}</strong> frame{windowFrames.length !== 1 ? 's' : ''} in window
          </span>
        )}
      </div>
    </div>
  );
}