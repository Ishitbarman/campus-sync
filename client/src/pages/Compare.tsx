import { useEffect, useRef, useState } from 'react';
import { runCompare } from '../api';
import { BarChart } from '../components/BarChart';
import { conclusion } from '../lib/conclusion';
import type { CompareResult, CompareRow } from '../types';

function sumField(rows: CompareRow[], key: 'retransmissions' | 'retransmittedBytes' | 'durationMs') {
  return rows.reduce((total, row) => total + row[key], 0);
}

function getWinnerSummary(result: CompareResult) {
  const gbn = result.rows.filter((r) => r.protocol === 'gbn');
  const sr = result.rows.filter((r) => r.protocol === 'sr');
  const gbnBytes = sumField(gbn, 'retransmittedBytes');
  const srBytes = sumField(sr, 'retransmittedBytes');
  const gbnTime = sumField(gbn, 'durationMs');
  const srTime = sumField(sr, 'durationMs');

  if (srBytes < gbnBytes) {
    return {
      winner: 'Selective Repeat',
      headline: `Selective Repeat wins — ${(gbnBytes - srBytes).toLocaleString()} fewer bytes resent across all loss rates`,
      color: 'sr' as const,
    };
  }
  if (gbnBytes < srBytes) {
    return {
      winner: 'Go-Back-N',
      headline: `Go-Back-N wins this run — ${(srBytes - gbnBytes).toLocaleString()} fewer bytes resent`,
      color: 'gbn' as const,
    };
  }
  if (srTime !== gbnTime) {
    const faster = srTime < gbnTime ? 'Selective Repeat' : 'Go-Back-N';
    return {
      winner: faster,
      headline: `${faster} finished ${Math.abs(gbnTime - srTime)} ms faster overall`,
      color: 'neutral' as const,
    };
  }
  return {
    winner: 'Tie',
    headline: 'Both protocols performed identically on this run (try a higher loss rate or different seed)',
    color: 'neutral' as const,
  };
}

type WinnerColor = 'gbn' | 'sr' | 'neutral';

export function Compare() {
  const [source, setSource] = useState('lecture');
  const [file, setFile] = useState<File | null>(null);
  const [seed, setSeed] = useState(4);
  const [windowSize, setWindowSize] = useState(4);
  const [mode, setMode] = useState('demo10');
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState('');
  const stream = useRef<EventSource | null>(null);
  useEffect(() => () => stream.current?.close(), []);

  async function run() {
    const runId = Math.random().toString(36).slice(2, 10);
    const form = new FormData();
    for (const [key, value] of Object.entries({ runId, seed, windowSize, mode, losses: '0,5,10,20' })) {
      form.append(key, String(value));
    }
    if (source !== 'own') form.append('sampleId', source);
    else if (file) form.append('file', file);
    else {
      setError('Choose a file first');
      return;
    }

    setError('');
    setResult(null);
    setProgress('Starting benchmark…');
    stream.current = new EventSource(`/api/compare/${runId}/stream`);
    stream.current.addEventListener('progress', (message) => {
      const { done, total, row } = JSON.parse((message as MessageEvent).data);
      setProgress(`Run ${done} of ${total} complete (${row.protocol.toUpperCase()} at ${row.lossPercent}% loss)`);
    });
    try {
      setResult(await runCompare<CompareResult>(form));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      stream.current?.close();
      setProgress('');
    }
  }

  const gbnRows = result?.rows.filter((r) => r.protocol === 'gbn') ?? [];
  const srRows = result?.rows.filter((r) => r.protocol === 'sr') ?? [];
  const winnerInfo = result ? getWinnerSummary(result) : null;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Go-Back-N vs Selective Repeat</h1>
          <p className="page-subtitle">
            Benchmark the exact same file and random seed at 0%, 5%, 10%, and 20% packet loss.
          </p>
        </div>
      </header>

      <section className="card compare-controls">
        <label className="field">
          <span>File source</span>
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="lecture">Sample lecture video</option>
            <option value="attendance">Sample attendance CSV</option>
            <option value="own">My own file</option>
          </select>
        </label>
        {source === 'own' && (
          <label className="field">
            <span>Choose file</span>
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        <label className="field">
          <span>Seed</span>
          <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Window</span>
          <input type="number" min={1} value={windowSize} onChange={(e) => setWindowSize(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Framing</span>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="demo10">10 frames (up to 300 KB)</option>
            <option value="auto">16 KB frames</option>
          </select>
        </label>
        <button type="button" className="btn-primary" disabled={progress !== ''} onClick={run}>
          {progress ? 'Running…' : 'Run comparison'}
        </button>
        <span className="compare-status">{progress || 'Tests 0%, 5%, 10%, and 20% loss.'}</span>
      </section>

      {error && <p className="error">{error}</p>}

      {result && winnerInfo && (
        <>
          <div className={`winner-banner winner-${winnerInfo.color}`}>
            <div className="winner-icon">
              {winnerInfo.color === 'gbn' && 'GBN'}
              {winnerInfo.color === 'sr' && 'SR'}
              {winnerInfo.color === 'neutral' && '='}
            </div>
            <div>
              <span className={`pill ${winnerInfo.color === 'gbn' ? 'protocol-gbn' : winnerInfo.color === 'sr' ? 'protocol-sr' : 'good'}`}>
                Winner: {winnerInfo.winner}
              </span>
              <strong>{winnerInfo.headline}</strong>
            </div>
          </div>

          <div className="compare-columns">
            <section className="card protocol-column gbn">
              <div className="card-header">
                <h2>Go-Back-N</h2>
                <span className="pill protocol-gbn">Cumulative ACK</span>
              </div>
              <div className="compare-metrics">
                <div>
                  <strong>{sumField(gbnRows, 'retransmissions')}</strong>
                  <span>Total resent frames</span>
                </div>
                <div>
                  <strong>{sumField(gbnRows, 'retransmittedBytes').toLocaleString()} B</strong>
                  <span>Total resent data</span>
                </div>
                <div>
                  <strong>{sumField(gbnRows, 'durationMs')} ms</strong>
                  <span>Cumulative time</span>
                </div>
              </div>
              <div className="protocol-efficiency">
                <span>Avg efficiency: <strong>{gbnRows.length ? Math.round(gbnRows.reduce((s, r) => s + r.efficiencyPercent, 0) / gbnRows.length) : 0}%</strong></span>
              </div>
            </section>

            <section className="card protocol-column sr">
              <div className="card-header">
                <h2>Selective Repeat</h2>
                <span className="pill protocol-sr">Per-frame ACK + Buffer</span>
              </div>
              <div className="compare-metrics">
                <div>
                  <strong>{sumField(srRows, 'retransmissions')}</strong>
                  <span>Total resent frames</span>
                </div>
                <div>
                  <strong>{sumField(srRows, 'retransmittedBytes').toLocaleString()} B</strong>
                  <span>Total resent data</span>
                </div>
                <div>
                  <strong>{sumField(srRows, 'durationMs')} ms</strong>
                  <span>Cumulative time</span>
                </div>
              </div>
              <div className="protocol-efficiency">
                <span>Avg efficiency: <strong>{srRows.length ? Math.round(srRows.reduce((s, r) => s + r.efficiencyPercent, 0) / srRows.length) : 0}%</strong></span>
              </div>
            </section>
          </div>

          <div className="chart-row">
            <section className="card">
              <BarChart title="Retransmitted data" rows={result.rows} value="retransmittedBytes" unit="bytes" />
            </section>
            <section className="card">
              <BarChart title="Total transfer time" rows={result.rows} value="durationMs" unit="ms" />
            </section>
          </div>

          <section className="card conclusion-card">
            <h2>Analysis</h2>
            <p>{conclusion(result)}</p>
          </section>

          <section className="card">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Loss</th>
                    <th>Protocol</th>
                    <th>Resent frames</th>
                    <th>Resent bytes</th>
                    <th>Bytes on wire</th>
                    <th>Time</th>
                    <th>Efficiency</th>
                    <th>Checksum</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={`${r.protocol}-${r.lossPercent}`}>
                      <td className="num">{r.lossPercent}%</td>
                      <td>
                        <span className={`pill protocol-${r.protocol}`}>
                          {r.protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'}
                        </span>
                      </td>
                      <td className="num">{r.retransmissions}</td>
                      <td className="num">{r.retransmittedBytes.toLocaleString()}</td>
                      <td className="num">{r.bytesOnWire.toLocaleString()}</td>
                      <td className="num">{r.durationMs} ms</td>
                      <td className="num">{r.efficiencyPercent}%</td>
                      <td>
                        <span className={`pill ${r.checksumOk ? 'good' : 'bad'}`}>
                          {r.checksumOk ? '✓ OK' : '✗ Fail'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}