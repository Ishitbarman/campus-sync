import { useEffect, useState } from 'react';
import { getHistory } from '../api';
import { AttendanceIcon, LectureIcon, WifiIcon, ShieldCheckIcon, ClockIcon, SpeedIcon } from '../components/Icons';
import type { HistoryItem } from '../types';

function deriveLinkIndicator(items: HistoryItem[]): { label: string; detail: string; tone: 'good' | 'warn' | 'bad' } {
  const latest = items[0];
  if (!latest) return { label: 'Campus Wi-Fi Ready', detail: 'No transfers recorded yet', tone: 'good' };
  const loss = latest.link?.lossPercent ?? 0;
  if (loss >= 20) return { label: 'Crowded network', detail: `Last run: ${loss}% loss · ${latest.link.delayMs} ms`, tone: 'bad' };
  if (loss > 0 || (latest.link?.loseData?.length ?? 0) > 0) {
    return { label: 'Lossy link simulated', detail: `Last run: ${loss}% loss · ${latest.retransmissions} retx`, tone: 'warn' };
  }
  return { label: 'Good campus Wi-Fi', detail: `Last run: 0% loss · ${latest.link?.delayMs ?? 30} ms`, tone: 'good' };
}

interface SummaryStat {
  icon: React.ReactNode;
  value: string | number;
  label: string;
  trend?: string;
}

function SummaryCard({ stat }: { stat: SummaryStat }) {
  return (
    <section className="card summary-card">
      <div className="summary-icon">{stat.icon}</div>
      <div className="summary-content">
        <div className="summary-value">{stat.value}</div>
        <div className="summary-label">{stat.label}</div>
        {stat.trend && <div className="summary-trend">{stat.trend}</div>}
      </div>
    </section>
  );
}

export function Dashboard() {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getHistory().then(setItems, (e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!items) return <div className="card loading-card">Loading transfer history…</div>;

  const ok = items.filter((t) => t.checksumOk);
  const saved = ok.reduce((total, t) => total + t.onceOnlyBytes, 0);
  const avgEfficiency = items.length
    ? Math.round(items.reduce((sum, t) => sum + t.efficiencyPercent, 0) / items.length)
    : null;
  const linkStatus = deriveLinkIndicator(items);

  const totalRetransmissions = items.reduce((sum, t) => sum + t.retransmissions, 0);
  const totalDuration = items.reduce((sum, t) => sum + t.durationMs, 0);
  const avgDuration = items.length ? Math.round(totalDuration / items.length) : 0;

  const gbnCount = items.filter((t) => t.protocol === 'gbn').length;
  const srCount = items.filter((t) => t.protocol === 'sr').length;

  const stats: SummaryStat[] = [
    { icon: <ShieldCheckIcon width={24} height={24} />, value: items.length, label: 'Total Transfers', trend: `${ok.length} verified, ${items.length - ok.length} failed` },
    { icon: <SpeedIcon width={24} height={24} />, value: saved.toLocaleString(), label: 'Bytes Delivered', trend: 'SHA-256 verified' },
    { icon: <ClockIcon width={24} height={24} />, value: `${avgDuration} ms`, label: 'Avg Transfer Time', trend: `${totalRetransmissions} total retransmissions` },
    { icon: <WifiIcon width={24} height={24} />, value: avgEfficiency !== null ? `${avgEfficiency}%` : '—', label: 'Avg Efficiency', trend: `${gbnCount} GBN · ${srCount} SR` },
  ];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>CampusSync Overview</h1>
          <p className="page-subtitle">
            Reliable attendance &amp; lecture uploads over lossy campus networks using Go-Back-N and Selective Repeat.
          </p>
        </div>
        <div className={`link-indicator tone-${linkStatus.tone}`}>
          <WifiIcon width={18} height={18} />
          <div>
            <strong>{linkStatus.label}</strong>
            <span>{linkStatus.detail}</span>
          </div>
        </div>
      </header>

      <div className="summary-grid">
        {stats.map((stat, i) => (
          <SummaryCard key={i} stat={stat} />
        ))}
      </div>

      <div className="quick-actions">
        <a href="#/attendance" className="action-card">
          <AttendanceIcon width={24} height={24} />
          <div>
            <strong>Upload Attendance CSV</strong>
            <span>Send register via Go-Back-N &amp; flag defaulters below 75%</span>
          </div>
          <span className="action-arrow">→</span>
        </a>
        <a href="#/lecture" className="action-card">
          <LectureIcon width={24} height={24} />
          <div>
            <strong>Upload Lecture Video</strong>
            <span>Send MP4/WebM via Selective Repeat or Go-Back-N</span>
          </div>
          <span className="action-arrow">→</span>
        </a>
      </div>

      <section className="card">
        <div className="card-header">
          <h2>Recent uploads</h2>
          <span className="pill neutral">{Math.min(20, items.length)} shown</span>
        </div>
        {items.length === 0 ? (
          <p className="empty-state">
            No uploads yet. Start with an <a href="#/attendance">attendance upload</a> or a{' '}
            <a href="#/lecture">lecture upload</a>.
          </p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>File</th>
                  <th>Protocol</th>
                  <th>Frames</th>
                  <th>Status</th>
                  <th>Duration</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.slice(0, 20).map((t) => (
                  <tr key={t.id}>
                    <td className="muted">{new Date(t.createdAt).toLocaleString()}</td>
                    <td className="file-cell">{t.fileName}</td>
                    <td>
                      <span className={`pill protocol-${t.protocol}`}>
                        {t.protocol === 'gbn' ? 'Go-Back-N' : 'Selective Repeat'}
                      </span>
                    </td>
                    <td className="num">{t.frames}</td>
                    <td>
                      <div className="status-badges">
                        <span className={`pill ${t.checksumOk ? 'good' : 'bad'}`}>
                          {t.checksumOk ? 'Verified' : 'Failed'}
                        </span>
                        {t.retransmissions > 0 && (
                          <span className="pill warn">
                            Retried {t.retransmissions} {t.retransmissions === 1 ? 'frame' : 'frames'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="num">{t.durationMs} ms</td>
                    <td className="right">
                      <a className="table-action" href={`#/inspector/${t.id}`}>
                        Inspect →
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}