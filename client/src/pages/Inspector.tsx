import { useEffect, useState } from 'react';
import { getHistory, getTransfer } from '../api';
import { EventLog } from '../components/EventLog';
import { SequenceDiagram } from '../components/SequenceDiagram';
import { WindowStrip } from '../components/WindowStrip';
import { useReplay } from '../hooks/useReplay';
import { deriveState } from '../lib/replay';
import type { HistoryItem, TransferEvent } from '../types';
import { usePresentation } from '../App';

const NONE: TransferEvent[] = [];

export function Inspector({ id, presenting = false }: { id?: string; presenting?: boolean }) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loaded, setLoaded] = useState<{ id: string; events: TransferEvent[] } | null>(null);
  const [error, setError] = useState('');
  const chosen = id ?? items[0]?.id;
  const events = loaded && loaded.id === chosen ? loaded.events : NONE;
  const item = items.find((t) => t.id === chosen);
  const replay = useReplay(events);
  const { presenting: globalPresenting } = usePresentation();
  const isPresenting = presenting || globalPresenting;

  useEffect(() => { getHistory().then(setItems, (e) => setError(e.message)); }, []);
  useEffect(() => {
    if (!chosen) return;
    setError('');
    getTransfer(chosen).then((t) => setLoaded({ id: chosen, events: t.events }), (e) => setError(e.message));
  }, [chosen]);

  const state = deriveState(events.slice(0, replay.cursor), item?.frames ?? 0, item?.protocol ?? 'gbn');

  useEffect(() => {
    if (!isPresenting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

      switch (event.key) {
        case ' ':
          event.preventDefault();
          replay.toggle();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          replay.seek(replay.cursor - 1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          replay.seek(replay.cursor + 1);
          break;
        case 'r':
        case 'R':
          event.preventDefault();
          replay.seek(0);
          replay.toggle();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPresenting, replay, events.length]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Transfer Inspector</h1>
          <p className="page-subtitle">Replay frame-by-frame to see exactly how Go-Back-N and Selective Repeat handle loss, retransmission, and window flow.</p>
        </div>
      </header>

      {error && <p className="error">{error}</p>}
      {!chosen ? (
        <p className="notice">No transfers yet. Upload a file first.</p>
      ) : (
        <>
          <section className="card player-bar">
            <select aria-label="Transfer" value={chosen} onChange={(e) => { window.location.hash = `#/inspector/${e.target.value}`; }}>
              {items.map((t) => (
                <option key={t.id} value={t.id}>
                  {new Date(t.createdAt).toLocaleTimeString()} · {t.protocol.toUpperCase()} · {t.fileName} · {t.retransmissions} resent
                </option>
              ))}
            </select>
            <button type="button" className="btn-primary btn-sm" onClick={replay.toggle}>{replay.playing ? 'Pause' : 'Play'}</button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => replay.seek(replay.cursor - 1)}>◀ Step</button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => replay.seek(replay.cursor + 1)}>Step ▶</button>
            <input type="range" aria-label="Position" min="0" max={events.length} value={replay.cursor} onChange={(e) => replay.seek(Number(e.target.value))} />
            <span>{replay.cursor}/{events.length}</span>
            <select aria-label="Speed" value={replay.speed} onChange={(e) => replay.setSpeed(Number(e.target.value))}>
              {[0.5, 1, 2, 4].map((s) => <option key={s} value={s}>{s}×</option>)}
            </select>
            {isPresenting && (
              <span className="kbd-hint" aria-hidden="true">
                <kbd>Space</kbd> Play/Pause · <kbd>←/→</kbd> Step · <kbd>R</kbd> Restart
              </span>
            )}
          </section>
          {item && <section className="card"><WindowStrip frames={state.frames} base={state.base} windowSize={item.windowSize} /></section>}
          <div className="inspector-layout">
            <section className="card"><SequenceDiagram events={events} cursor={replay.cursor} /></section>
            <section className="card"><EventLog events={events} cursor={replay.cursor} onSeek={replay.seek} /></section>
          </div>
        </>
      )}
    </div>
  );
}