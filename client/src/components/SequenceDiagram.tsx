import { useEffect, useMemo, useRef, useState } from 'react';
import { buildArrows, layoutY } from '../lib/replay';
import type { TransferEvent } from '../types';

const SENDER = 70;
const LINK = 300;
const RECEIVER = 530;
const WIDTH = 600;

const LANE_LABELS = [
  { x: SENDER, label: 'Sender' },
  { x: LINK, label: 'Link' },
  { x: RECEIVER, label: 'Receiver' },
] as const;

interface ArrowData {
  key: number;
  pkt: 'DATA' | 'ACK';
  seq: number;
  retx: boolean;
  from: number;
  to: number | null;
  dropped: boolean;
}

/** Sender | Link | Receiver lanes. `cursor` is how many events are visible. */
export function SequenceDiagram({ events, cursor }: { events: TransferEvent[]; cursor: number }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: WIDTH, height: 0 });
  const y = useMemo(() => layoutY(events), [events]);
  const arrows = useMemo(() => buildArrows(events), [events]);
  const height = (y.at(-1) ?? 0) + 40;

  useEffect(() => {
    setDimensions((d) => ({ ...d, height }));
  }, [height]);

  useEffect(() => {
    const box = scroller.current;
    const svg = box?.firstElementChild as SVGSVGElement | null;
    if (!box || !svg || cursor === 0) return;
    const scale = svg.clientWidth / WIDTH;
    box.scrollTop = cursor >= events.length ? 0 : Math.max(0, y[cursor - 1] * scale - box.clientHeight + 60);
  }, [cursor, y, events.length]);

  const visibleArrows = arrows.filter((a) => a.from < cursor);
  const visibleTimeouts = events.slice(0, cursor).map((e, i) => (e.kind === 'TIMEOUT' ? { e, i } : null)).filter(Boolean) as { e: TransferEvent; i: number }[];

  return (
    <div className="sequence" role="img" aria-label="Sequence diagram showing packet flow between Sender, Link, and Receiver">
      <svg className="lane-heads" viewBox={`0 0 ${WIDTH} 28`} aria-hidden="true">
        {LANE_LABELS.map(({ x, label }) => (
          <g key={label}>
            <line x1={x} x2={x} y1="0" y2="28" className="lane" />
            <text x={x} y="18" textAnchor="middle" fontSize="11" fontWeight={600} fill="var(--fg-muted)">{label}</text>
          </g>
        ))}
      </svg>
      <div className="sequence-scroll" ref={scroller}>
        <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none">
          <defs>
            <marker id="arrowhead-data" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="var(--gbn)" />
            </marker>
            <marker id="arrowhead-ack" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="var(--success)" />
            </marker>
            <marker id="arrowhead-retx" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="var(--warning)" />
            </marker>
          </defs>
          {[SENDER, LINK, RECEIVER].map((x) => (
            <line key={x} className="lane" x1={x} x2={x} y1="0" y2={height} />
          ))}
          {visibleArrows.map((a) => {
            const data = a.pkt === 'DATA';
            const x1 = data ? SENDER : RECEIVER;
            const finished = a.to !== null && a.to < cursor;
            const stopsAtLink = !finished || a.dropped;
            const x2 = stopsAtLink ? LINK : data ? RECEIVER : SENDER;
            const y1 = y[a.from];
            const y2 = stopsAtLink ? y1 + 12 : y[a.to!];
            const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
            const isRetx = a.retx;
            const isDropped = a.dropped && finished;
            const isPending = !finished && !a.dropped;
            const strokeColor = data ? (isRetx ? 'var(--warning)' : 'var(--gbn)') : 'var(--success)';
            const strokeWidth = isRetx ? 2.5 : 1.8;
            const strokeDasharray = isPending ? '8 5' : 'none';
            const markerEnd = data ? (isRetx ? 'url(#arrowhead-retx)' : 'url(#arrowhead-data)') : 'url(#arrowhead-ack)';

            return (
              <g key={a.key} className={`arrow ${data ? 'data' : 'ack'}${isRetx ? ' retx' : ''}${isPending ? ' pending' : ''}${isDropped ? ' dropped' : ''}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDasharray}
                  markerEnd={isDropped ? undefined : markerEnd}
                  style={{ transition: 'stroke-dashoffset 300ms ease' }}
                />
                {isDropped && (
                  <g className="cross">
                    <line x1={x2 - 8} y1={y2 - 8} x2={x2 + 8} y2={y2 + 8} stroke="var(--danger)" strokeWidth="2.5" />
                    <line x1={x2 + 8} y1={y2 - 8} x2={x2 - 8} y2={y2 + 8} stroke="var(--danger)" strokeWidth="2.5" />
                    <circle cx={x2} cy={y2} r="10" fill="none" stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="4 3" />
                  </g>
                )}
                <text
                  x={data ? x1 + 10 : x1 - 10}
                  y={y1 - 4}
                  textAnchor={data ? 'start' : 'end'}
                  fontSize="10"
                  fill="var(--fg-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {a.pkt} {a.seq}{isRetx ? ' (resent)' : ''}
                </text>
              </g>
            );
          })}
          {visibleTimeouts.map(({ e, i }) => (
            <g key={e.id} className="timeout">
              <circle cx={SENDER} cy={y[i]} r="6" fill="var(--danger)" fillOpacity="0.3" />
              <circle cx={SENDER} cy={y[i]} r="4" fill="var(--danger)" />
              <text x={SENDER - 10} y={y[i] + 3} textAnchor="end" fontSize="10" fill="var(--danger)" fontWeight="500">
                timeout {e.seq}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}