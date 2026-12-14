import type { Frame } from '../lib/replay';

export type TileStatus = 'waiting' | 'inflight' | 'acknowledged' | 'lost' | 'resent' | 'buffered';

const STATUS_LABELS: Record<TileStatus, string> = {
  waiting: 'Waiting',
  inflight: 'In flight',
  acknowledged: 'Acknowledged',
  lost: 'Lost',
  resent: 'Resent',
  buffered: 'Buffered',
};

function resolveTileStatus(frame: Frame): TileStatus {
  if (frame.sender === 'acked') return 'acknowledged';
  if (frame.receiver === 'buffered') return 'buffered';
  if (frame.sender === 'lost') return 'lost';
  if (frame.sender === 'retx') return 'resent';
  if (frame.sender === 'inflight') return 'inflight';
  return 'waiting';
}

interface FrameGridProps {
  frames: Frame[];
  base: number;
  windowSize: number;
}

export function FrameGrid({ frames, base, windowSize }: FrameGridProps) {
  const windowEnd = Math.min(base + windowSize - 1, frames.length);

  return (
    <div className="frame-grid-wrap">
      <div className="frame-grid" role="list" aria-label="Frame transmission status">
        {frames.map((frame) => {
          const status = resolveTileStatus(frame);
          const inWindow = frame.seq >= base && frame.seq <= windowEnd;
          return (
            <div
              key={frame.seq}
              role="listitem"
              className={`frame-tile ${status}${inWindow ? ' in-window' : ''}${frame.resent ? ' was-resent' : ''}`}
              title={`Frame ${frame.seq}: ${STATUS_LABELS[status]}${frame.resent ? ' (was resent)' : ''}`}
            >
              <span className="frame-seq">#{frame.seq}</span>
              <span className="frame-state">{STATUS_LABELS[status]}</span>
            </div>
          );
        })}
      </div>
      <div className="legend">
        {(Object.keys(STATUS_LABELS) as TileStatus[]).map((key) => (
          <span key={key}>
            <i className={`swatch ${{ waiting: 'unsent', inflight: 'inflight', acknowledged: 'acked', lost: 'lost', resent: 'retx', buffered: 'buffered' }[key]}`} />
            {STATUS_LABELS[key]}
          </span>
        ))}
        <span>
          <i className="swatch window-key" />
          sender window ({base}–{windowEnd})
        </span>
      </div>
    </div>
  );
}
