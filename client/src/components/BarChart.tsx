import { useEffect, useState } from 'react';
import type { CompareRow } from '../types';

interface Props {
  title: string;
  rows: CompareRow[];
  value: 'retransmittedBytes' | 'durationMs';
  unit: string;
}

const W = 520;
const H = 240;
const LEFT = 62;
const BOTTOM = 38;
const TOP = 24;

/** Grouped animated bars: one group per loss rate, one bar per protocol. */
export function BarChart({ title, rows, value, unit }: Props) {
  const [animated, setAnimated] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 50);
    return () => clearTimeout(t);
  }, [rows, value]);

  const rates = [...new Set(rows.map((r) => r.lossPercent))];
  const max = Math.max(1, ...rows.map((r) => r[value]));
  const plot = H - BOTTOM - TOP;
  const group = (W - LEFT) / Math.max(1, rates.length);
  const bar = Math.min(44, group / 2 - 8);

  return (
    <figure className="chart">
      <figcaption>
        {title} <span className="chart-unit">({unit})</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        <defs>
          <linearGradient id="grad-gbn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--gbn)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--gbn)" stopOpacity="0.5" />
          </linearGradient>
          <linearGradient id="grad-sr" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sr)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--sr)" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((step) => {
          const y = TOP + plot * (1 - step);
          return (
            <g key={step} className="grid">
              <line x1={LEFT} x2={W - 8} y1={y} y2={y} />
              <text x={LEFT - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--fg-subtle)">
                {Math.round(max * step).toLocaleString()}
              </text>
            </g>
          );
        })}
        {rows.map((r) => {
          const x =
            LEFT +
            rates.indexOf(r.lossPercent) * group +
            group / 2 +
            (r.protocol === 'gbn' ? -bar - 3 : 3);
          const targetHeight = Math.max(2, (r[value] / max) * plot);
          const y = TOP + plot - targetHeight;
          const height = animated ? targetHeight : 0;
          const animY = animated ? y : TOP + plot;

          return (
            <g key={`${r.protocol}-${r.lossPercent}`} className={`bar ${r.protocol}`}>
              <rect
                className="bar-rect"
                x={x}
                y={animY}
                width={bar}
                height={height}
                rx="4"
                fill={r.protocol === 'gbn' ? 'url(#grad-gbn)' : 'url(#grad-sr)'}
                style={{
                  transformOrigin: `${x + bar / 2}px ${TOP + plot}px`,
                  transition: animated ? 'height 600ms cubic-bezier(0.16, 1, 0.3, 1), y 600ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
                }}
              >
                <title>{`${r.protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'} at ${r.lossPercent}%: ${r[value]} ${unit}`}</title>
              </rect>
              <text
                className="bar-value"
                x={x + bar / 2}
                y={Math.max(TOP + 4, animY - 6)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--fg)"
                opacity={animated && height > 16 ? 1 : 0}
                style={{ transition: 'opacity 200ms ease' }}
              >
                {r[value].toLocaleString()}
              </text>
            </g>
          );
        })}
        {rates.map((rate, i) => (
          <text key={rate} className="axis-label" x={LEFT + i * group + group / 2} y={H - 12} textAnchor="middle" fontSize="11" fill="var(--fg-muted)">
            {rate}% loss
          </text>
        ))}
      </svg>
      <div className="legend">
        <span>
          <i className="swatch gbn" />
          Go-Back-N
        </span>
        <span>
          <i className="swatch sr" />
          Selective Repeat
        </span>
      </div>
    </figure>
  );
}