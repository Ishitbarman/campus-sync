import { useEffect, useRef, useState, type DragEvent } from 'react';
import { getAttendance, getPresets, loadSample } from '../api';
import { AttendanceTable } from '../components/AttendanceTable';
import { ChecksumBadge } from '../components/ChecksumBadge';
import { Counters } from '../components/Counters';
import { FrameGrid } from '../components/FrameGrid';
import { UploadCloudIcon } from '../components/Icons';
import { LinkControls, toSettings } from '../components/LinkControls';
import { ProgressRing } from '../components/ProgressRing';
import { SummaryCard } from '../components/SummaryCard';
import { useTransfer } from '../hooks/useTransfer';
import { describeLatestEvent } from '../lib/narrate';
import { deriveState, frameCount } from '../lib/replay';
import type { Attendance, Preset, Protocol, Settings } from '../types';

const START: Settings = {
  windowSize: 4,
  delayMs: 100,
  timeoutMs: 800,
  lossPercent: 0,
  seed: 1,
  loseData: '',
  loseAcks: '',
};

const PAGES = {
  attendance: {
    title: 'Attendance Upload',
    subtitle: 'Transfer student attendance CSV over a lossy campus link using Go-Back-N.',
    preset: 'q7',
    protocol: 'gbn' as Protocol,
    accept: '.csv',
    sample: 'Use sample CSV',
    hint: 'CSV register up to 5 MB',
  },
  lecture: {
    title: 'Lecture Upload',
    subtitle: 'Transfer recorded lecture video using Selective Repeat or Go-Back-N.',
    preset: 'q8',
    protocol: 'sr' as Protocol,
    accept: 'video/mp4,video/webm',
    sample: 'Use sample video',
    hint: 'MP4 or WebM up to 5 MB',
  },
};

function formatSpeed(bytes: number, elapsedMs: number): string {
  if (elapsedMs <= 0 || bytes <= 0) return '—';
  const kbps = bytes / 1024 / (elapsedMs / 1000);
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(1)} MB/s`;
  return `${Math.round(kbps)} KB/s`;
}

export function Upload({ kind }: { kind: 'attendance' | 'lecture' }) {
  const page = PAGES[kind];
  const [presets, setPresets] = useState<Preset[]>([]);
  const [settings, setSettings] = useState(START);
  const [protocol, setProtocol] = useState(page.protocol);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sent, setSent] = useState({ frames: 0, windowSize: 4, protocol: page.protocol, fileSize: 0 });
  const [sheet, setSheet] = useState<Attendance | null>(null);
  const [problem, setProblem] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { live, start } = useTransfer();
  const busy = live.status === 'running' || live.status === 'queued';

  useEffect(() => {
    getPresets().then(
      (all) => {
        setPresets(all.filter((p) => !p.sample || p.sample === kind));
        const demo = all.find((p) => p.id === page.preset);
        if (demo) setSettings((s) => toSettings(demo.values, s));
      },
      (e) => setProblem(e.message),
    );
  }, [kind, page.preset]);

  useEffect(() => {
    if (kind !== 'attendance' || !live.summary?.checksumOk) return;
    getAttendance(live.summary.id).then(setSheet, (e) => setProblem(e.message));
  }, [kind, live.summary]);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  }

  function upload() {
    if (!file) return;
    setSheet(null);
    setProblem('');
    setSent({
      frames: frameCount(file.size),
      windowSize: settings.windowSize,
      protocol,
      fileSize: file.size,
    });
    const form = new FormData();
    for (const [key, value] of Object.entries({ kind, protocol, mode: 'demo10', ...settings })) {
      form.append(key, String(value));
    }
    form.append('file', file);
    start(form);
  }

  const state = deriveState(live.events, sent.frames, sent.protocol);
  const ackedCount = state.frames.filter((f) => f.sender === 'acked').length;
  const summary = live.summary;
  const elapsedMs = summary?.durationMs ?? (live.events.at(-1)?.t ?? 0);
  const deliveredBytes = summary
    ? summary.fileSize
    : sent.frames > 0
      ? Math.round((ackedCount / sent.frames) * sent.fileSize)
      : 0;
  const caption = describeLatestEvent(live.events, sent.protocol, sent.windowSize, sent.frames);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>{page.title}</h1>
          <p className="page-subtitle">{page.subtitle}</p>
        </div>
        <span className={`pill protocol-${protocol}`}>
          {protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'}
        </span>
      </header>

      <div className="upload-hero-grid">
        <section className="card upload-config">
          <div
            className={`dropzone${dragging ? ' dragging' : ''}${file ? ' has-file' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            aria-label="Choose or drop file to upload"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={page.accept}
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <UploadCloudIcon width={36} height={36} className="dropzone-icon" />
            {file ? (
              <>
                <strong className="dropzone-filename">{file.name}</strong>
                <span className="dropzone-meta">
                  {file.size.toLocaleString()} bytes · {frameCount(file.size)} frames · Click or drop to replace
                </span>
              </>
            ) : (
              <>
                <strong>Drag &amp; drop your file here, or click to browse</strong>
                <span className="dropzone-meta">{page.hint}</span>
              </>
            )}
          </div>

          <div className="sample-row">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => loadSample(kind).then(setFile, (e) => setProblem(e.message))}
            >
              {page.sample}
            </button>

            {kind === 'lecture' && (
              <label className="protocol-picker">
                <span>Protocol</span>
                <select value={protocol} onChange={(e) => setProtocol(e.target.value as Protocol)}>
                  <option value="sr">Selective Repeat</option>
                  <option value="gbn">Go-Back-N</option>
                </select>
              </label>
            )}
          </div>

          <LinkControls presets={presets} settings={settings} onChange={setSettings} />

          <button type="button" className="btn-primary btn-upload" disabled={!file || busy} onClick={upload}>
            {busy ? 'Transferring frames…' : 'Start reliable upload'}
          </button>
        </section>

        <div className="upload-live-col">
          {(problem || live.error) && <p className="error">{problem || live.error}</p>}
          {live.status === 'queued' && (
            <div className="card notice-card">Waiting in transfer queue — position {live.queue}</div>
          )}

          {live.status === 'idle' && (
            <section className="card live-placeholder">
              <h2>Live frame telemetry</h2>
              <p>
                Select a sample file or drop your own, pick a campus link profile, and start the upload to watch
                each frame travel, drop, buffer, and acknowledge in real time.
              </p>
            </section>
          )}

          {live.status !== 'idle' && sent.frames > 0 && (
            <section className="card live-telemetry">
              <div className="telemetry-top">
                <ProgressRing completed={ackedCount} total={sent.frames} />
                <div className="telemetry-head">
                  <div className="telemetry-title-row">
                    <h2>
                      {sent.protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'} · {ackedCount}/{sent.frames} frames acked
                    </h2>
                    {summary && <ChecksumBadge ok={summary.checksumOk} />}
                  </div>
                  <p className="live-caption" aria-live="polite">
                    {summary?.checksumOk
                      ? `Transfer verified, SHA-256 matches (${summary.retransmissions} resent in ${summary.durationMs} ms).`
                      : caption}
                  </p>
                </div>
              </div>

              <FrameGrid frames={state.frames} base={state.base} windowSize={sent.windowSize} />

              <Counters
                values={[
                  ['Resent frames', state.counters.retransmissions],
                  ['Timeouts', state.counters.timeouts],
                  ['Transfer speed', formatSpeed(deliveredBytes, elapsedMs)],
                  ['ACKs / Drops', `${state.counters.acks} / ${state.counters.drops}`],
                ]}
              />
            </section>
          )}

          {summary && (
            <>
              <div className={`verify-banner ${summary.checksumOk ? 'good' : 'bad'}`}>
                <ChecksumBadge ok={summary.checksumOk} detailed />
                <span>
                  {summary.checksumOk
                    ? `${summary.fileName} reconstructed intact across ${summary.frames} frames.`
                    : 'Reconstructed file failed SHA-256 verification.'}
                </span>
              </div>

              <div className="result-grid">
                {kind === 'attendance' && sheet && <AttendanceTable data={sheet} />}
                {kind === 'lecture' && summary.checksumOk && (
                  <section className="card player-card">
                    <div className="card-header">
                      <h2>Verified lecture playback</h2>
                      <ChecksumBadge ok={summary.checksumOk} />
                    </div>
                    <video key={summary.id} controls preload="auto" src={`/api/files/${summary.id}`} />
                  </section>
                )}
                <SummaryCard summary={summary} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
